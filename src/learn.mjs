// Learning from each run: (1) how often each outlet turns out right, (2) outlets it had not heard of before.
import { counts, lastClosed } from './window.mjs';
import { norm, slug, reliability, baseReliability, setLearned, setHonesty, headlinePenalty, setFound, isKnownOutlet, looksLikeOutlet } from './extract.mjs';
const DAY = 864e5, EXPECT = { Medical: 0.9, 'Deal agreed': 0.9, Bid: 0.5, Talks: 0.4 }; // how often a claim at this stage should come true
const TYPE = { joined: 'in', left: 'out', loaned: 'out' };

// Compare every settled story with what each outlet claimed. Ratings move slowly, and never by more than 15 points.
export function learnResults(state, now) {
  const T = state.track ??= {}, S = state.settled ??= {}, V = state.verdicts ??= [], by = {}, shutAt = +new Date(lastClosed(now)?.closes ?? NaN);
  for (const r of state.reports) for (const p of r.players) if (counts(r, p)) (by[p.id + '|' + p.dir] ??= []).push({ ...r, ...p });
  for (const [k, reps] of Object.entries(by)) {
    const [id, dir] = k.split('|'), name = norm(state.players[id]?.name ?? id), last = Math.max(...reps.map(r => +new Date(r.date)));
    const move = (state.moves || []).find(m => TYPE[m.type] === dir && norm(m.name) === name && new Date(m.date) >= last - 3 * DAY), quiet = now - last > 60 * DAY,
      // Once a window shuts, links made before then are settled. Outgoing ones wait longer, as some leagues abroad shut later.
      shut = shutAt && last < shutAt && now > shutAt + (dir === 'in' ? 3 : 14) * DAY && !reps.some(r => /\bsummer\b|next season|end of the season|pre-?contract/i.test(r.title));
    if (!move && !quiet && !shut) continue;
    const best = {};
    for (const r of reps) { if (move && new Date(r.date) > new Date(move.date) - DAY / 2) continue; const e = EXPECT[r.stage] ?? 0.2; if (!best[r.origin] || e > best[r.origin].e) best[r.origin] = { e, club: r.club, url: r.url }; }
    for (const [o, b] of Object.entries(best)) {
      const s = o + '|' + k; if (S[s]) continue; S[s] = now;
      const right = !!move && !(dir === 'out' && move.club && b.club && norm(move.club) !== norm(b.club)), t = T[o] ??= { n: 0, right: 0, delta: 0 };
      t.n++; if (right) t.right++; t.delta += (right ? 1 : 0) - b.e;
      V.unshift({ outlet: o, player: state.players[id]?.name ?? id, dir, club: b.club || null, url: b.url, right, at: new Date(now).toISOString(), ...(move && { went: move.club || null }) }); V.length = Math.min(V.length, 200);
    }
  }
  for (const [k, t] of Object.entries(S)) if (now - t > 200 * DAY) delete S[k];
  setLearned(Object.fromEntries(Object.entries(T).map(([o, t]) => [o, Math.max(-0.15, Math.min(0.15, t.delta / (t.n + 8)))])));
}
// (3) How often a site's transfer headlines match what the story says. Only counted when there was text to compare.
export function noteHeadline(state, source, bad) { const h = (state.honesty ??= {})[source] ??= { n: 0, bad: 0 }; h.n++; if (bad) h.bad++; if (h.n > 200) { h.n /= 2; h.bad /= 2; } }
export const useHonesty = state => setHonesty(state.honesty ??= {});
// (4) Topics: the owner's corrections, and headlines where the AI reader and the word model agreed. Newest 400 kept.
export function learnTopic(state, l) { const L = state.lessons ??= [], i = L.findIndex(x => x.title === l.title); if (i >= 0) { if (L[i].by === 'owner' && l.by !== 'owner') return; L.splice(i, 1); } L.unshift(l); const ai = L.filter(x => x.by !== 'owner').slice(0, 400); state.lessons = [...L.filter(x => x.by === 'owner'), ...ai]; }
const CREDIT = /(?:[Aa]ccording to|[Aa]s per|[Rr]eported by|[Vv]ia|[Rr]eports? (?:from|in|by)|[Cc]laims? (?:from|by)|[Ss]peaking to)\s+(?:the\s+)?(?:(?:German|French|Spanish|Italian|Portuguese|Dutch|Turkish|Belgian|Brazilian|British|Danish|Swedish|Austrian)\s+)?(?:(?:transfer|football|sports|media|news)\s+)*(?:(?:newspaper|outlet|publication|website|journalist|insider|reporter|expert|paper|broadcaster)\s+)?(\p{Lu}[\p{L}\d'’&-]+(?:\s+\p{Lu}[\p{L}\d'’&-]+){0,2})/gu;
export function spotOutlets(state, item, now) {
  const F = state.found ??= {}, names = new Set([...[item.title, item.desc, item.body.slice(0, 2500)].join('. ').matchAll(CREDIT)].map(m => m[1].replace(/[’']s$/, '')));
  const people = new Set(Object.values(state.players).map(p => norm(p.name)));
  for (const n of names) {
    const k = slug(n); if (k.length < 3 || people.has(norm(n)) || isKnownOutlet(n) || !looksLikeOutlet(n)) continue;
    const e = F[k] ??= { name: n, seen: 0, days: [], first: new Date(now).toISOString() }, d = item.date.toISOString().slice(0, 10);
    e.seen++; if (!e.days.includes(d)) e.days.push(d); e.last = Math.max(e.last || 0, +item.date);
  }
}
// Used as a source in its own right after three stories on at least two days. It starts with a low rating.
export function useFoundOutlets(state, now) {
  for (const [k, e] of Object.entries(state.found ??= {})) { if (now - e.last > 120 * DAY) delete state.found[k]; else e.active = e.seen >= 3 && e.days.length >= 2; }
  setFound(Object.values(state.found).filter(e => e.active).map(e => e.name));
}
export const sourceNotes = (state, name) => { const t = state.track?.[name], b = baseReliability(name), r = reliability(name); return { rating: r, change: Math.round(r * 100) - Math.round(b * 100), judged: t?.n || 0, right: t?.right || 0, ...((h => h?.n >= 10 && { headlines: Math.round(h.n), misleading: Math.round(h.bad), lost: Math.round(headlinePenalty(name) * 100) })(state.honesty?.[name])) }; };
