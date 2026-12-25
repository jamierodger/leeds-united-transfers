// Fixtures from the official site, and team news for Leeds and the next opponent.
// Injuries are read with fixed rules, not AI: a player is listed only if the article's own words say so.
import { readFileSync } from 'node:fs';
import { readPage, readFeed, clean, safeUrl } from './feeds.mjs';
import { norm } from './extract.mjs';
import { readWikiSquad } from './squad.mjs';
const DAY = 864e5, FIXTURES = 'https://www.leedsunited.com/en/matches/mens/fixtures';
const clubs = JSON.parse(readFileSync(new URL('../config/opponents.json', import.meta.url)));
export const clubInfo = name => { const k = Object.keys(clubs).find(c => c !== '_help' && norm(name).includes(norm(c))); return k ? clubs[k] : { bbc: norm(name).replace(/ /g, '-'), wiki: name + ' F.C.' }; };
const RULES = 7; // raise this when the reading rules change, so pages are read again
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseFixtures(html) {
  const out = [];
  for (const card of html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ').split(/data-testid="fixture-card-slotted"/).slice(1)) {
    const t = card.replace(/^[^>]*>/, '').split(/<[^>]+>/).map(clean).filter(x => x && x !== '/').slice(0, 14), i = t.findIndex((x, n) => /^[HAN]$/.test(x) && /^(?:Home|Away|Neutral)$/.test(t[n - 1] || ''));
    if (i < 0) continue;
    const time = t.find(x => /^\d\d:\d\d$/.test(x)), d = t.find(x => /^\d{1,2}(?:st|nd|rd|th) [A-Z][a-z]{2} \d{4}$/.test(x)); if (!d) continue;
    const [day, mon, year] = d.split(' '), m = MONTHS.indexOf(mon.toLowerCase());
    // The page's times are UTC, so a 3pm summer kick-off is printed as 14:00.
    out.push({ opponent: t[i + 1], home: t[i] === 'H', venue: t[i + 2] || '', comp: t[i + 3] || '', date: new Date(Date.UTC(+year, m, parseInt(day), ...(time || '12:00').split(':').map(Number))).toISOString(), tbc: !time });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
const NAMED = { uml: '\u0308', acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', cedil: '\u0327', ring: '\u030a', caron: '\u030c' };
export const letters = s => s.replace(/&([a-z])(uml|acute|grave|circ|tilde|cedil|ring|caron);/gi, (m, l, a) => (l + NAMED[a.toLowerCase()]).normalize('NFC')).replace(/&oslash;/g, 'ø');
export function articleOf(html) {
  const h = letters(html), title = clean(h.match(/<meta[^>]*og:title[^>]*content="([^"]*)"/i)?.[1] || h.match(/<meta[^>]*content="([^"]*)"[^>]*og:title/i)?.[1] || h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  const paras = [...h.replace(/<(script|style|svg|nav|footer|header|aside)[\s\S]*?<\/\1>/gi, ' ').matchAll(/<(p|li|h[234])(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map(m => clean(m[2])).filter(x => x.length > 25);
  const d = h.match(/>\s*(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{2})\s*</);
  return { title, paras, date: d ? new Date(`${d[1]} ${d[2]} 20${d[3]} 12:00 UTC`).toISOString() : null };
}
const SUSPENDED = /\bsuspen(?:ded|sion)|\bbanned\b|\bban\b|fifth (?:yellow|booking)|sent off/i;
const OUT = /\bruled out|\bruling [\p{L} ]{0,40}out|\bsidelined|\bwithout\b|\bunavailable|won.t (?:be (?:available|involved|fit)|make it|feature|play)|(?:not|isn.t) (?:be )?(?:available|ready)|\bwill (?:also )?miss|\b(?:is|are|remains?|still) (?:out|missing|absent|injured)\b|\bout (?:for|until|with|injured)|already missing|\bsurgery|\boperation|long[- ]term|(?:same|current) injur|will not (?:feature|play|be)|injur(?:ed|ies)[^.]{0,40}(?:with|:)/iu;
const DOUBT = /\bdoubt|n.t look (?:too |so )?(?:good|great)|\bstruggl|touch and go|\bassess|question marks?|late (?:call|decision|test|fitness)|wait and see|50.50|hope(?:s|d|ful|fully)?\b[^.]{0,60}(?:available|back|involved|ready|fit)|\bknock\b|(?:groin|adductor|hamstring|knee|ankle|calf|muscle|muscular|back|hip|foot|fitness|injury) (?:problem|issue|concern)s?|too early to say/i;
const BACK = /(?:back|return(?:ed|s|ing)?|join(?:ed|s)?|part|involved|train(?:ed|ing)) (?:in|to|with|of|into) (?:\w+ )?(?:training|team|group|squad|contention|session)|available again|\bis (?:fit|available|back)\b|could (?:return|be (?:in|back))|(?:nearing|close to|set for) (?:a |his )?return|\bfit again/i;
// Plainly bad news: "it doesn't look too good that he is available" must not be read as "is available".
const BAD = /\bdoubtful|n.t look|not look(?:ing)? (?:too |so |very )?good|\bstruggl|touch and go/i;
const WHY = /\b(hamstring|groin|adductor|knee|ankle|calf|thigh|foot|ribs?|shoulder|hip|achilles|muscle|muscular|illness|ill|virus|concussion|toe|wrist|quad|hernia|metatarsal|cruciate|acl|elbow|jaw|heel|abdominal|hand|broken \w+|knock|surgery)\b/i;
const last = n => { const w = norm(n).split(' '); return w.length > 1 ? w.slice(1).join(' ') : w[0]; };
const has = (t, s) => ` ${norm(t)} `.includes(` ${s} `);

const CONTEXT = /injur|fitness|doubt|\btraining\b|available|recover|surgery|suspen/i, ALONE = 34;
// official = the club's own article. Other outlets are held to a stricter test: one player in the sentence, and the status in that same sentence.
export function readStatus(paras, squad, official = true) {
  const names = squad.map(n => ({ n, s: last(n), tail: norm(n).split(' ').at(-1) })), dup = s => names.filter(x => x.tail === s).length > 1;
  const who = t => names.filter(x => has(t, norm(x.n)) || (x.s !== x.tail && has(t, x.s)) || (!dup(x.tail) && x.tail.length > 3 && has(t, x.tail)));
  const lines = paras.flatMap(p => p.split(/(?<=[.!?]["”’']?)\s+(?=["“‘']?\p{Lu})/u)).flatMap(s => {
    // "without A and B, while C is suspended": treat each part separately when both parts name someone.
    const parts = s.split(/,?\s+(?:while|whereas|but|although|and there are)\s+/i); return parts.length > 1 && parts.every(p => who(p).length) ? parts : [s];
  });
  const out = new Map();
  lines.forEach((line, i) => {
    const here = who(line); if (!here.length) return;
    let text = line; // carry on while the manager is still talking about the same player
    if (official && here.length === 1) for (let j = i + 1; j < Math.min(i + 6, lines.length) && !who(lines[j]).length; j++) text += ' ' + lines[j];
    for (const p of here) {
      const n = p.n, own = line, N = norm(line), box = q => { const full = N.indexOf(norm(q.n)), a = full >= 0 ? full : N.indexOf(q.tail); return [a, a + (full >= 0 ? norm(q.n) : q.tail).length]; };
      const gap = (q, m) => { const [a, z] = box(q); return m.index >= z ? m.index - z : a - (m.index + m[0].length); };
      // In a sentence with several players, a suspension belongs only to the name nearest the word.
      const near = here.length === 1 || [...N.matchAll(/suspen\w+|banned|\bban\b/g)].some(m => gap(p, m) < ALONE && here.every(q => q === p || gap(q, m) > gap(p, m)));
      const many = here.length > 1 && !official, ctx = WHY.test(text) || CONTEXT.test(text);
      const w = N.indexOf('without '), gone = OUT.test(own) && (official || ctx) && (OUT.test(own.replace(/\bwithout\b/gi, '')) || (w >= 0 && box(p)[0] > w && box(p)[0] - w < 70));
      const st = SUSPENDED.test(own) && near ? 'suspended' : many ? null : SUSPENDED.test(own) && here.length > 1 ? null : gone ? 'out' : BAD.test(own) && ctx ? 'bad' : BACK.test(own) && ctx ? 'back' : DOUBT.test(own) && ctx ? 'doubt'
        : here.length === 1 && official && ctx ? (BACK.test(text) && !OUT.test(text) && !BAD.test(text) ? 'back' : OUT.test(text) ? 'out' : DOUBT.test(text) ? 'doubt' : null) : null;
      const why = here.length === 1 ? (own.match(WHY)?.[1] || text.match(WHY)?.[1]) : null, e = out.get(n) ?? { name: n, status: null, why: null };
      const rank = { suspended: 4, out: 3, bad: 2.5, back: 2, doubt: 1 }; // back in training outranks "has had a groin problem"
      if (st && (!e.status || rank[st] > rank[e.status])) e.status = st;
      e.why ??= why?.toLowerCase() || null; out.set(n, e);
    }
  });
  return [...out.values()].filter(e => e.status).map(e => ({ ...e, status: e.status === 'bad' ? 'doubt' : e.status, why: e.status === 'suspended' ? null : e.why }));
}
const NEWSY = /injur|team[- ]?news|squad update|fitness|doubt|press[- ]?conf|pre-?match|previews?\b|predicted|absence|availab|every word|key lines/i;
const NOT = /women|u-?(?:18|21|23)s?\b|under-|academy|youth|fpl|ticket|guide|how-?to-?watch|how to watch|opposite|quiz|gallery|kit|interview|highlights/i;

export async function updateMatchday(state, items, { f = fetch, now = Date.now(), log = () => {} } = {}) {
  const M = state.matchday ??= {}; if (M.rules !== RULES) { M.read = {}; M.rules = RULES; } M.read ??= {};
  try { const x = parseFixtures(await readPage(FIXTURES, f)); if (!x.length) throw new Error('no fixtures recognised'); M.last = [M.last, ...(M.fixtures || []), ...x].filter(q => q && +new Date(q.date) < now).sort((a, b) => b.date.localeCompare(a.date))[0]; M.fixtures = x; M.fixturesAt = now; log(`✓ Fixtures: ${x.length}`); } catch (e) { log(`✗ Fixtures: ${e.message}. Keeping the last list`); }
  const over = x => now - new Date(x.date) > 2.5 * 36e5, next = (M.fixtures || []).find(x => !over(x)); if (!next) return;
  if (M.next !== next.date + next.opponent) { M.lastMatch = M.next ? now : null; M.next = next.date + next.opponent; for (const k in M.read) if (now - M.read[k].at > 20 * DAY) delete M.read[k]; }
  const since = Math.max(now - 7 * DAY, M.lastMatch || 0), soon = new Date(next.date) - now < 6 * DAY, info = clubInfo(next.opponent), tag = norm(next.opponent).split(' ')[0];
  const look = async (side, squad, cands, max) => {
    let got = 0;
    for (const c of cands) {
      const key = side + '|' + c.url; if (got >= max) break;
      if (!M.read[key]) try {
        const a = articleOf(await readPage(c.url, f)), text = a.paras.join(' ');
        if (side !== 'leeds' && c.official && !/\bLeeds\b/.test(text)) { M.read[key] = { at: now, players: [] }; continue; }
        M.read[key] = { at: now, side, title: c.title || a.title.replace(/\s*[-|]\s*(?:Leeds United|Aston Villa).*$/, ''), url: c.url, source: c.source, official: !!c.official, date: a.date || c.date || new Date(now).toISOString(), players: readStatus(a.paras, squad, !!c.official) };
        log(`  Team news (${side}): ${M.read[key].players.map(p => p.name + ' ' + p.status).join(', ') || 'nobody listed'} [${c.source}]`);
      } catch (e) { log(`  Team news: ${c.source} ${e.message}`); if (/answered 4|automatically/.test(e.message)) M.read[key] = { at: now, players: [] }; continue; }
      if (M.read[key].players.length) got++;
    }
  };
  const ours = Object.values(state.book).filter(e => e.status === 'here').map(e => e.name);
  const seen = new Map([...state.reports, ...items].map(r => [r.url, r]));
  const about = [...seen.values()].filter(r => +new Date(r.date) > since && NEWSY.test(r.title) && !NOT.test(r.title) && r.title).map(r => ({ url: r.url, title: r.title, source: r.source, date: new Date(r.date).toISOString(), official: r.source === 'Leeds United (official)' })).sort((a, b) => b.date.localeCompare(a.date));
  await look('leeds', ours, about.filter(r => r.official && /injur|team news|squad|doubt|fitness|line-?up|press|previews?/i.test(r.title)), 2);
  await look('leeds', ours, about.filter(r => !r.official && /BBC|Yorkshire|Leeds Live|Sky|Sports Mole/.test(r.source) && /leeds/i.test(r.title) && /injur|team news|doubt|predicted/i.test(r.title) && !new RegExp(`^(?:triple )?${tag}|${tag}[\\p{L} ]* predicted`, 'iu').test(r.title)), 2);
  if (soon) {
    if (M.squadOf !== next.opponent) try { const rows = await readWikiSquad(f, info.wiki); M.squad = rows.filter(x => x.status === 'here').map(x => x.name); M.squadOf = next.opponent; log(`✓ ${next.opponent} squad: ${M.squad.length}`); } catch (e) { log(`✗ ${next.opponent} squad: ${e.message}`); }
    if (M.squadOf === next.opponent) {
      let club = [];
      if (info.news) try {
        const html = await readPage(info.news, f), links = [...new Set([...html.matchAll(/href="([^"#?]+)"/g)].map(m => { try { return safeUrl(new URL(m[1], info.news)); } catch { return null; } }))];
        club = links.filter(u => u && NEWSY.test(u.replace(/[-_]/g, ' ').replace(/prematch/i, 'pre-match')) && !NOT.test(u.replace(/_/g, '-')) && new URL(u).hostname === new URL(info.news).hostname && new URL(u).pathname.split('/').filter(Boolean).length > 1)
          .sort((a, b) => /team-?news|injur/i.test(b) - /team-?news|injur/i.test(a)).slice(0, 6).map(url => ({ url, source: next.opponent + ' (official)', official: true }));
        log(`✓ ${next.opponent} club site: ${club.length} possible team news pages`);
      } catch (e) { log(`✗ ${next.opponent} club site: ${e.message}`); }
      await look('them', M.squad, club, 2);
      let bbc = []; try { bbc = (await readFeed({ feed: `https://feeds.bbci.co.uk/sport/football/teams/${info.bbc}/rss.xml` }, f)).map(i => ({ ...i, source: 'BBC Sport' })); } catch (e) { log(`✗ BBC ${next.opponent}: ${e.message}`); }
      const pool = [...bbc.filter(i => /injur|team news|doubt|fit|return|press|ruled out|available|update/i.test(i.title + i.desc)), ...items.filter(i => new RegExp(tag, 'i').test(i.title) && new RegExp(`^${tag}`, 'i').test(i.title) && /injur|team news|predicted|line-?up/i.test(i.title) && i.source === 'Sports Mole')]
        .filter(i => +i.date > since && !NOT.test(i.title)).map(i => ({ url: i.url, title: i.title, source: i.source, date: i.date.toISOString() }));
      await look('them', M.squad, pool, 2);
    }
  }
}
// Newest club source first; other outlets only fill gaps. Suspensions last for one match.
export function matchdayView(state, now) {
  const M = state.matchday; if (!M?.fixtures) return null;
  const up = M.fixtures.filter(x => now - new Date(x.date) < 2.5 * 36e5), since = Math.max(now - 7 * DAY, M.lastMatch || 0);
  const side = s => {
    const reads = Object.values(M.read || {}).filter(r => r.side === s && r.players?.length && new Date(r.date) > since).sort((a, b) => b.official - a.official || b.date.localeCompare(a.date)), out = new Map();
    // A club's newest team news replaces its earlier articles, which may be about a previous match.
    const top = reads.find(r => r.official && r.players.length > 1); if (top) for (let i = reads.length; i--;) if (new Date(reads[i].date) < +new Date(top.date) - 12 * 36e5) reads.splice(i, 1);
    for (const r of reads) for (const p of r.players) if (!out.has(p.name)) out.set(p.name, { ...p, source: r.source, official: r.official, url: r.url, date: r.date }); else out.get(p.name).why ??= p.why;
    const rank = { suspended: 0, out: 1, doubt: 2, back: 3 };
    return { players: [...out.values()].sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name)), from: reads.map(({ title, url, source, date, official }) => ({ title, url, source, date, official })) };
  };
  return { next: up[0] || null, fixtures: up.slice(0, 8), leeds: side('leeds'), them: M.squadOf === up[0]?.opponent ? side('them') : { players: [], from: [] }, checked: M.fixturesAt ? new Date(M.fixturesAt).toISOString() : null };
}
