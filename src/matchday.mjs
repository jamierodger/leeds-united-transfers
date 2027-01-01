// Fixtures from the official site, and team news for us and the next opponent.
// Injuries are read with fixed rules, not AI: a player is listed only if the article's own words say so.
import { readPage, readFeed, clean, safeUrl } from './feeds.mjs';
import { norm, reliability } from './extract.mjs';
import { matchPages } from './teams.mjs';
import { codeOf, ukTime } from './league.mjs';
import { readWikiSquad } from './squad.mjs';
import { club, US, BOSS, looksUs, rx, shared, config } from './club.mjs';
const DAY = 864e5, FIXTURES = club.pages.fixtures && club.site + club.pages.fixtures;
const clubs = { ...shared('opponents.json'), ...club.opponents }, OURS = rx()`\b${US}\b`, EACH = rx('g')`\b${US}\b`, OURS_OR_BOSS = rx('i')`${US}|${BOSS}`, SITE_NAME = rx()`\s*[-|]\s*(?:${club.name}|Aston Villa).*$`;
export const clubInfo = name => { const k = Object.keys(clubs).find(c => c !== '_help' && norm(name).includes(norm(c))); return k ? clubs[k] : { bbc: norm(name).replace(/ /g, '-'), wiki: name + ' F.C.' }; };
const RULES = 12; // raise this when the reading rules change, so pages are read again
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
// For a club whose own fixture page cannot be read: the league's list, plus cup ties and announced times typed in config.
export function listedFixtures(L, typed = []) {
  const us = L?.names && codeOf(club.name, L.names), out = us ? (L.fixtures || []).filter(x => x.home === us || x.away === us).map(x => { const home = x.home === us; return { opponent: L.names[home ? x.away : x.home], home, venue: home ? club.ground : '', comp: club.league.name, date: x.date, tbc: !!x.tbc }; }) : [];
  for (const t of typed) { const date = ukTime(t.date, t.time), hit = out.find(x => x.comp === t.comp && x.home === t.home && x.opponent === t.opponent); if (!hit) out.push({ opponent: t.opponent, home: t.home, venue: t.venue || (t.home ? club.ground : ''), comp: t.comp, date, tbc: !t.time }); else if (hit.tbc && t.time) Object.assign(hit, { date, tbc: false }); }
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
// The ban is over: "returns from suspension", "has served his one-match ban".
const SERVED = /\b(?:return\w*|back|available|eligible|welcom\w*|free)\b[^.]{0,60}\b(?:suspen|ban\b)|\b(?:served|serving out|after serving|having served|completed)\b[^.]{0,40}\b(?:ban|suspension)\b|\b(?:ban|suspension) (?:is |has |now )*(?:over|served|ended|expired|complete)|\bafter (?:a |his |the )?(?:[\w-]+ )?(?:ban|suspension)\b/i, NOT_YET = /\b(?:will|must|to|set to|still) (?:serve|miss)|\bmiss(?:es|ing)?\b|\bwithout\b|\bstart(?:s|ed)? (?:a|his)\b/i;
const GAMES = /\b(two|three|four|five|six|[2-9])[- ](?:match|game)/i, NUM = { two: 2, three: 3, four: 4, five: 5, six: 6 };
// A stand-in for a banned player is not banned himself.
const REPLACES = /\b(?:replac\w*|in place of|instead of|deputis\w*|com(?:es?|ing) in for|step\w* in for|for the (?:suspended|banned))\b/i;
// "Longstaff leads the side with the suspended captain watching on": the ban is somebody else's.
const OTHER = (n, tail) => { const m = n.match(/\b(?:the|a|their|his|with|for|key|of) (?:suspended|banned)((?: \w+){1,4})/); return !!m && !m[1].split(' ').includes(tail); };
const SHARED = [[/^ (?:\w+ ){0,3}(?:unavailable |out |miss(?:ing|es)? |banned |absent )?(?:\w+ ){0,2}(?:suspended|suspension|banned)\b/, 'suspended'], [/^ (?:are|were|remain|all|both|have)\b(?: \w+){0,6} (?:out|absent|absentees|sidelined|injured|unavailable|through injury)\b/, 'out'], [/^ (?:are|remain|both|all)\b(?: \w+){0,4} (?:doubts|doubtful)\b/, 'doubt']];
const SUSPENDED = /\bsuspen(?:ded|sion)|\bbanned\b|\bban\b|fifth (?:yellow|booking)|sent off/i;
const OUT = /\bruled out|\bruling [\p{L} ]{0,40}out|\bsidelined|\bwithout\b|\bunavailable|won.t (?:be (?:available|involved|fit)|make it|feature|play)|(?:not|isn.t) (?:be )?(?:available|ready)|\bwill (?:also )?miss|\b(?:is|are|remains?|still) (?:out|missing|absent|injured)\b|\bout (?:for|until|with|injured)|already missing|\bsurgery|\boperation|long[- ]term|(?:same|current) injur|will not (?:feature|play|be)|injur(?:ed|ies)[^.]{0,40}(?:with|:)/iu;
const DOUBT = /\bdoubt|n.t look (?:too |so )?(?:good|great)|\bstruggl|touch and go|\bassess|question marks?|late (?:call|decision|test|fitness)|wait and see|50.50|hope(?:s|d|ful|fully)?\b[^.]{0,60}(?:available|back|involved|ready|fit)|\bknock\b|(?:groin|adductor|hamstring|knee|ankle|calf|muscle|muscular|back|hip|foot|fitness|injury) (?:problem|issue|concern)s?|too early to say|(?:limped|forced|taken|came) off (?:injured|with)|suspected [\w ]{3,30}(?:injury|strain|tear)/i;
const BACK = /(?:back|return(?:ed|s|ing)?|join(?:ed|s)?|part|involved|train(?:ed|ing)) (?:in|to|with|of|into) (?:\w+ )?(?:training|team|group|squad|contention|session)|available again|\bis (?:fit|available|back)\b|could (?:return|be (?:in|back))|(?:nearing|close to|set for) (?:a |his )?return|\bfit again/i;
// Plainly bad news: "it doesn't look too good that he is available" must not be read as "is available".
const BAD = /\bdoubtful|n.t look|not look(?:ing)? (?:too |so |very )?good|\bstruggl|touch and go/i;
const WHY = /\b(hamstring|groin|adductor|knee|ankle|calf|thigh|foot|ribs?|shoulder|hip|achilles|muscle|muscular|illness|ill|virus|concussion|calves|toe|wrist|quad|hernia|metatarsal|cruciate|acl|elbow|jaw|heel|abdominal|hand|broken \w+|knock|surgery)\b/i;
const last = n => { const w = norm(n).split(' '); return w.length > 1 ? w.slice(1).join(' ') : w[0]; };
const has = (t, s) => ` ${norm(t)} `.includes(` ${s} `);

const CONTEXT = /injur|fitness|doubt|\btraining\b|available|recover|surgery|suspen/i, ALONE = 34;
// official = the club's own article. Other outlets are held to a stricter test: one player in the sentence, and the status in that same sentence.
export function readStatus(paras, squad, official = true) {
  const names = squad.map(n => ({ n, s: last(n), tail: norm(n).split(' ').at(-1) })), dup = s => names.filter(x => x.tail === s).length > 1;
  // A surname alone must stand alone: "Wilson Odobert" and "James Maddison" are not our Harry Wilson and Daniel James.
  const alone = (t, n) => { const end = n.split(' ').at(-1), first = n.split(' ')[0]; return [...t.matchAll(new RegExp(`(?<![\\p{L}'’-])${end.replace(/[^\p{L}'’-]/gu, '.')}(?![\\p{L}-])`, 'gu'))].some(m => { const next = t.slice(m.index + end.length), prev = t.slice(0, m.index).match(/(\S+)\s+(\p{Lu}[\p{Ll}'’-]+)\s+$/u); return !/^ \p{Lu}\p{Ll}/u.test(next) && !(prev && norm(prev[2]).slice(0, 2) !== norm(first).slice(0, 2) && !/[.!?:"“]$/.test(prev[1])); }); };
  const who = t => names.filter(x => has(t, norm(x.n)) || (x.s !== x.tail && has(t, x.s)) || (!dup(x.tail) && x.tail.length > 3 && has(t, x.tail) && alone(t, x.n)));
  const lines = paras.flatMap(p => p.split(/(?<=[.!?]["”’']?)\s+(?=["“‘']?\p{Lu})/u)).flatMap(s => {
    // "With Ampadu missing through suspension, Longstaff may drop deeper": the second half is about someone else.
    const w = s.match(/^((?:With|Without)\b.*?\b(?:suspen\w+|ban|banned|injur\w+|out|absent|absence|unavailable|sidelined)),\s+(.+)$/s); if (w && who(w[1]).length && who(w[2]).length) return [w[1], w[2]];
    // "without A and B, while C is suspended": treat each part separately when both parts name someone.
    const parts = s.split(/,?\s+(?:while|whereas|but|although|and there are)\s+/i); return parts.length > 1 && parts.every(p => who(p).length) ? parts : [s];
  });
  const n0 = p => p.n.split(' ').at(-1).toLowerCase(), out = new Map();
  // Plain lists: "Out: Brenden Aaronson (foot), Daniel James. Doubtful: Anton Stach (ribs)".
  for (const p of paras) for (const m of p.matchAll(/\b(out|injured|doubtful|doubts?|suspended|banned)\s*:\s*([^:]{3,400}?)(?=\s*\b(?:out|injured|doubtful|doubts?|suspended|banned|possible|predicted|returning)\b[^:.]{0,40}:|$)/gi)) {
    const kind = m[1].toLowerCase(), st = /^sus|^ban/.test(kind) ? 'suspended' : /^doubt/.test(kind) ? 'doubt' : 'out';
    for (const x of who(m[2])) { const after = m[2].slice(m[2].toLowerCase().indexOf(x.n.split(' ').at(-1).toLowerCase())).match(/^[^,(]{0,30}\(([^)]{2,30})\)/)?.[1]; out.set(x.n, { name: x.n, status: st, why: st === 'suspended' ? null : after?.match(WHY)?.[1]?.toLowerCase() || null, listed: true }); }
  }
  const spots = l => who(l).map(p => l.toLowerCase().indexOf(p.n.split(' ').at(-1).toLowerCase())).filter(i => i >= 0); // where each player is named
  // "With Coyle (concussion), Targett (ankle) and Stroud (calf) still out, and Giles (calf) a doubt": each name takes the next status given.
  for (const line of lines) {
    const hits = who(line).map(p => ({ p, m: line.match(new RegExp(`${p.n.split(' ').at(-1).replace(/[^\p{L}'’-]/gu, '.')}\\s*\\(([^)]{2,40})\\)`, 'iu')) })).filter(h => h.m && (WHY.test(h.m[1]) || /suspen|banned/i.test(h.m[1]))).sort((a, b) => a.m.index - b.m.index); let next = null;
    for (let i = hits.length; i--;) { const h = hits[i], from = h.m.index + h.m[0].length, tail = line.slice(from, Math.min(from + 90, ...spots(line).filter(x => x >= from)));
      const say = /suspen|banned/i.test(h.m[1]) ? 'suspended' : /\b(?:doubt|question mark|touch and go|late (?:call|test|decision))/i.test(tail) ? 'doubt' : /\b(?:return|back in|fit again|available)/i.test(tail) && !/\bun|\bnot\b|n['’]t/i.test(tail) ? 'back' : /\b(?:out|absent|sidelined|unavailable|injured|miss\w*)\b/i.test(tail) ? 'out' : next || 'out'; next = say === 'suspended' ? next : say;
      if (!out.get(h.p.n)?.listed) out.set(h.p.n, { name: h.p.n, status: say, why: say === 'suspended' ? null : h.m[1].match(WHY)?.[1]?.toLowerCase() || null, listed: true }); }
  }
  lines.forEach((line, i) => {
    if (/^(?:out|injured|doubtful|doubts?|suspended|banned)\s*:/i.test(line)) return; const everyone = who(line), here = everyone.filter(p => !out.get(p.n)?.listed); if (!here.length) return;
    // "Aaronson and Joseph are long-term absentees": one status for everyone in the list.
    const L = norm(line), order = here.map(p => ({ p, i: L.lastIndexOf(p.tail) })).sort((a, b) => a.i - b.i), end = order.at(-1), joined = order.length > 1 && order.every((o, k) => !k || L.slice(order[k - 1].i + order[k - 1].p.tail.length, o.i).split(' ').every(w => !w || w === 'and' || w === 'both' || norm(o.p.n).split(' ').includes(w)));
    const shared = joined ? SHARED.find(([re]) => re.test(L.slice(end.i + end.p.tail.length)))?.[1] ?? null : null;
    let text = line; // carry on while the manager is still talking about the same player
    if (official && here.length === 1) for (let j = i + 1; j < Math.min(i + 6, lines.length) && !who(lines[j]).length; j++) text += ' ' + lines[j];
    for (const p of here) {
      // If others in the sentence are already dealt with, only read the part about him.
      const at = line.toLowerCase().indexOf(n0(p)), own = here.length < everyone.length && at >= 0 ? line.slice(at, Math.min(line.length, ...spots(line).filter(x => x > at))) : line, n = p.n, N = norm(line), box = q => { const full = N.indexOf(norm(q.n)), a = full >= 0 ? full : N.indexOf(q.tail); return [a, a + (full >= 0 ? norm(q.n) : q.tail).length]; };
      const gap = (q, m) => { const [a, z] = box(q); return m.index >= z ? m.index - z : a - (m.index + m[0].length); };
      // In a sentence with several players, a suspension belongs only to the name nearest the word.
      const near = (REPLACES.test(own) || OTHER(N, p.tail)) && here.length === 1 ? false : (here.length === 1 && (official || !/suspen|banned|\bban\b/.test(N) || [...N.matchAll(/suspen\w+|banned|\bban\b/g)].some(m => gap(p, m) < 70))) || shared === 'suspended' || [...N.matchAll(/suspen\w+|banned|\bban\b/g)].some(m => gap(p, m) < ALONE && here.every(q => q === p || gap(q, m) > gap(p, m)));
      const many = here.length > 1 && !official && !shared, ctx = WHY.test(text) || CONTEXT.test(text);
      const w = N.indexOf('without '), gone = OUT.test(own) && (official || ctx) && (OUT.test(own.replace(/\bwithout\b/gi, '')) || (w >= 0 && box(p)[0] > w && box(p)[0] - w < 70));
      const st = shared && shared !== 'suspended' ? shared : SERVED.test(own) && !NOT_YET.test(own) && near ? 'served' : SUSPENDED.test(own) && near ? 'suspended' : many ? null : SUSPENDED.test(own) && (here.length > 1 || REPLACES.test(own) || OTHER(N, p.tail)) ? null : gone ? 'out' : BAD.test(own) && ctx ? 'bad' : BACK.test(own) && ctx ? 'back' : DOUBT.test(own) && ctx ? 'doubt'
        : here.length === 1 && official && ctx ? (BACK.test(text) && !OUT.test(text) && !BAD.test(text) ? 'back' : OUT.test(text) ? 'out' : DOUBT.test(text) ? 'doubt' : null) : null;
      const why = here.length === 1 ? (own.match(WHY)?.[1] || (own === line && text.match(WHY)?.[1])) || null : null, e = out.get(n) ?? { name: n, status: null, why: null };
      const rank = { served: 5, suspended: 4, out: 3, bad: 2.5, back: 2, doubt: 1 }; // back in training outranks "has had a groin problem"
      if (st && (!e.status || rank[st] > rank[e.status])) e.status = st;
      if (st === 'suspended') { const g = own.match(GAMES)?.[1]?.toLowerCase(); if (g) e.games = NUM[g] || +g; }
      e.why ??= why?.toLowerCase() || null; out.set(n, e);
    }
  });
  return [...out.values()].filter(e => e.status).map(({ listed, games, ...e }) => ({ ...e, ...(games > 1 && e.status === 'suspended' && { games }), status: e.status === 'bad' ? 'doubt' : e.status === 'served' ? 'back' : e.status, why: e.status === 'suspended' ? null : e.status === 'served' ? 'suspension' : e.why }));
}
const NEWSY = /suspen|\blate (?:calls?|decisions?|checks?)\b|\bban(?:ned)?\b|ruled out|return|\bmiss(?:es|ing)?\b|\bblow\b|\bboost\b|line-?up|recover|surgery|sidelined|injur|team[- ]?news|squad update|fitness|doubt|press[- ]?conf|pre-?match|previews?\b|predicted|absence|availab|every word|key lines/i;
const NOT = /women|u-?(?:18|21|23)s?\b|under-|academy|youth|fpl|ticket|guide|how-?to-?watch|how to watch|opposite|quiz|gallery|kit|interview|highlights|transfer|on this day|full-?time|player ratings|report\b/i;

const KEEP = 14 * DAY, HALF = 3 * DAY; // how long team news lasts, and how fast it fades
export async function updateMatchday(state, items, { f = fetch, now = Date.now(), log = () => {} } = {}) {
  const M = state.matchday ??= {}; if (M.rules !== RULES) { M.read = {}; M.rules = RULES; } M.read ??= {};
  if (!FIXTURES) { const all = listedFixtures(state.league, config('fixtures.json').games); if (all.length) { M.before = all.filter(q => +new Date(q.date) < now).slice(-3).reverse(); M.last = M.before[0] || M.last; M.fixtures = all.filter(q => now - new Date(q.date) < 2.5 * 36e5); M.fixturesAt = now; } log(`${all.length ? '✓' : '✗'} Fixtures: ${M.fixtures?.length || 0} to come, from the league's list`); }
  else try { const page = await readPage(FIXTURES, f), x = parseFixtures(page); if (!x.length) throw new Error('no fixtures recognised'); M.last = [M.last, ...(M.fixtures || []), ...x].filter(q => q && +new Date(q.date) < now).sort((a, b) => b.date.localeCompare(a.date))[0]; M.fixtures = x; M.fixturesAt = now; M.pages = Object.fromEntries(Object.entries({ ...M.pages, ...matchPages(page) }).sort().slice(-60)); log(`✓ Fixtures: ${x.length}`); } catch (e) { log(`✗ Fixtures: ${e.message}. Keeping the last list`); }
  const over = x => now - new Date(x.date) > 2.5 * 36e5, next = (M.fixtures || []).find(x => !over(x)); if (!next) return;
  if (M.next !== next.date + next.opponent) { M.lastMatch = M.next ? now : null; M.next = next.date + next.opponent; for (const k in M.read) if (now - M.read[k].at > 25 * DAY) delete M.read[k]; }
  // Reports about an opponent carry its name, so the last opponent's players can never show as the next one's.
  // Reports saved before that rule are kept only if every player in them belongs to this opponent.
  for (const [k, r] of Object.entries(M.read)) if (k.startsWith('them|')) { delete M.read[k]; if (M.squadOf === next.opponent && r.players?.length && r.players.every(p => M.squad.includes(p.name))) M.read[`them:${next.opponent}|${r.url}`] = { ...r, team: next.opponent }; }
  const since = now - KEEP, soon = new Date(next.date) - now < 6 * DAY, info = clubInfo(next.opponent), tag = norm(next.opponent).split(' ')[0];
  const look = async (side, squad, cands, max) => {
    let got = 0, failed = 0; // new pages opened in this run. A blocked page does not use up the limit
    for (const c of cands) {
      const key = (side === 'them' ? 'them:' + next.opponent : side) + '|' + c.url; if (got >= max) break;
      if (!M.read[key]) try {
        got++;
        const a = await readPage(c.url, f).then(articleOf).catch(e => { if (!c.text || c.text.length < 200) throw e; return { title: c.title, paras: c.text.split(/\n+/), date: null }; }), text = a.paras.join(' ');
        if ((side !== club.id && c.official && !OURS.test(text)) || (side === club.id && !c.official && (text.match(EACH) || []).length < 2)) { M.read[key] = { at: now, players: [] }; continue; }
        M.read[key] = { at: now, side, ...(side === 'them' && { team: next.opponent }), title: c.title || a.title.replace(SITE_NAME, ''), url: c.url, source: c.source, official: !!c.official, date: a.date || c.date || new Date(now).toISOString(), players: readStatus(a.paras, squad, !!c.official) };
        log(`  Team news (${side}): ${M.read[key].players.map(p => p.name + ' ' + p.status).join(', ') || 'nobody listed'} [${c.source}]`);
      } catch (e) { if (failed++ < 8) got--; log(`  Team news: ${c.source} ${e.message}`); if (/answered 4|automatically/.test(e.message)) M.read[key] = { at: now, players: [] }; }
    }
  };
  const ours = Object.values(state.book).filter(e => e.status === 'here').map(e => e.name);
  const seen = new Map([...state.reports, ...items].map(r => [r.url, r]));
  const text = r => [r.desc, r.body].filter(Boolean).join('\n');
  const about = [...seen.values()].filter(r => +new Date(r.date) > since && NEWSY.test(r.title) && !NOT.test(r.title)).map(r => ({ url: r.url, title: r.title, source: r.source, date: new Date(r.date).toISOString(), text: text(r), official: r.source === club.official })).sort((a, b) => b.date.localeCompare(a.date));
  // The manager's press conference is the best single source, but every outlet with a decent record is read as well.
  await look(club.id, ours, about.filter(r => r.official), 5);
  await look(club.id, ours, about.filter(r => !r.official && (reliability(r.source) >= 0.5 || r.source === 'Sports Mole') && (OURS_OR_BOSS.test(r.title) || ours.some(n => has(r.title, norm(n)))) && !new RegExp(`^(?:triple )?${tag}|${tag}[\\p{L} ]* predicted`, 'iu').test(r.title)).sort((a, b) => /injur|team news|suspension list/i.test(b.title) - /injur|team news|suspension list/i.test(a.title)), 8);
  if (soon) {
    if (M.squadOf !== next.opponent) try { const rows = await readWikiSquad(f, info.wiki); M.squad = rows.filter(x => x.status === 'here').map(x => x.name); M.squadOf = next.opponent; log(`✓ ${next.opponent} squad: ${M.squad.length}`); } catch (e) { log(`✗ ${next.opponent} squad: ${e.message}`); }
    if (M.squadOf === next.opponent) {
      let site = [];
      if (info.news) try {
        const html = await readPage(info.news, f), links = [...new Set([...html.matchAll(/href="([^"#?]+)"/g)].map(m => { try { return safeUrl(new URL(m[1], info.news)); } catch { return null; } }))];
        site = links.filter(u => u && NEWSY.test(u.replace(/[-_]/g, ' ').replace(/prematch/i, 'pre-match')) && !NOT.test(u.replace(/_/g, '-')) && new URL(u).hostname === new URL(info.news).hostname && new URL(u).pathname.split('/').filter(Boolean).length > 1)
          .sort((a, b) => /team-?news|injur/i.test(b) - /team-?news|injur/i.test(a)).slice(0, 6).map(url => ({ url, source: next.opponent + ' (official)', official: true }));
        log(`✓ ${next.opponent} club site: ${site.length} possible team news pages`);
      } catch (e) { log(`✗ ${next.opponent} club site: ${e.message}`); }
      await look('them', M.squad, site, 3);
      let bbc = []; try { bbc = (await readFeed({ feed: `https://feeds.bbci.co.uk/sport/football/teams/${info.bbc}/rss.xml` }, f)).map(i => ({ ...i, source: 'BBC Sport' })); } catch (e) { log(`✗ BBC ${next.opponent}: ${e.message}`); }
      const pool = [...bbc.filter(i => /injur|team news|doubt|fit|return|press|ruled out|available|update/i.test(i.title + i.desc)), ...items.filter(i => new RegExp(`\\b${tag}\\b`, 'i').test(i.title) && /injur|team news|predicted|line-?up|suspen|blow|ruled out|\bmiss/i.test(i.title) && (reliability(i.source) >= 0.5 || i.source === 'Sports Mole'))]
        .filter(i => +i.date > since && !NOT.test(i.title)).map(i => ({ url: i.url, title: i.title, source: i.source, date: i.date.toISOString(), text: text(i) })).sort((a, b) => b.date.localeCompare(a.date));
      await look('them', M.squad, pool, 5);
    }
  }
}
// Weighs up everything read about one side, as it stood at a given time.
// The club counts most, newer counts more, and outlets count by their rating. One weak outlet on its own is not enough.
function playedSince(state, team, from, to) {
  const L = state.league, c = L?.names && codeOf(team, L.names), d = c ? Object.entries(L.played || {}).filter(([k]) => k.split('_').includes(c)).map(([, x]) => +new Date(x)) : [], m = looksUs(team) ? +new Date(state.matchday.last?.date || 0) : 0;
  if (m && !d.some(x => Math.abs(x - m) < DAY / 2)) d.push(m); return d.filter(x => x > from && x < to).sort((a, b) => a - b);
}
// Long-term absences typed by hand, for a club that has a list. They read like one more story.
const TYPED = club.injuries ? config(club.injuries).players.map(p => ({ side: club.id, title: 'Long-term injuries', url: p.url, source: p.source, official: false, typed: p.days * DAY, date: p.date, players: [{ name: p.name, status: p.status, why: p.why }] })) : [];
export function weighNews(state, side, team, asOf) {
  const M = state.matchday, reads = [...Object.values(M.read || {}), ...TYPED].filter(r => r.side === side && (side !== 'them' || r.team === team) && r.players?.length && asOf - new Date(r.date) < (r.typed || KEEP) && +new Date(r.date) <= asOf).sort((a, b) => b.date.localeCompare(a.date)), by = new Map();
  const round = reads.find(r => r.official && r.players.length > 2); // the club's latest full update
  for (const r of reads) for (const p of r.players) {
    if (side === 'them' && !(M.squadOf === team && M.squad.includes(p.name))) continue; // second lock: only players in this club's squad
    const at = +new Date(r.date), games = playedSince(state, team, at, asOf), on = t => Object.values(M.sheets || {}).find(s => s.us && Math.abs(new Date(s.date) - t) < DAY / 2), sheets = side === club.id ? games.map(on).filter(Boolean) : [], sheet = sheets.length ? on(games.at(-1)) : null;
    if (p.status === 'suspended' && games.length >= (p.games || 1)) continue; // ban served
    if (p.status === 'back' && games.length) continue; // old news
    if (TYPED.length && side === club.id && !r.typed && p.status === 'out' && !p.why && games.length) continue; // left out of one team with no injury given, and the club has played since
    if (sheets.some(s => [...s.us.xi, ...s.us.subs].some(q => norm(q.name) === norm(p.name)))) continue; // he has been in a matchday squad since
    const w = r.typed ? 0.9 : (r.official ? 1.2 : reliability(r.source)) * 0.5 ** ((asOf - at) / HALF) * (round && r !== round && r.date < round.date && !round.players.some(q => q.name === p.name) ? 0.4 : 1);
    if (!by.has(p.name)) by.set(p.name, []); if (by.get(p.name).some(x => x.r.source === r.source)) continue; // each outlet's newest word only
    by.get(p.name).push({ ...p, w, r, missed: !!sheet });
  }
  const rank = { suspended: 0, out: 1, doubt: 2, back: 3 }, players = [];
  for (const [name, all] of by) {
    const e = all.some(x => x.status === 'back' && x.why === 'suspension') ? all.filter(x => x.status !== 'suspended') : all, sum = {}; for (const x of e) sum[x.status] = (sum[x.status] || 0) + x.w;
    if (!e.some(x => x.r.official || x.r.typed) && Math.max(...e.map(x => reliability(x.r.source))) < 0.3 && new Set(e.map(x => x.r.source)).size < 2) continue;
    const status = Object.keys(sum).sort((a, b) => sum[b] - sum[a] || rank[a] - rank[b])[0], say = e.filter(x => x.status === status).sort((a, b) => b.r.official - a.r.official || b.r.date.localeCompare(a.r.date)), top = say[0].r;
    players.push({ name, status, why: say.find(x => x.why)?.why ?? e.find(x => x.why && x.why !== 'suspension')?.why ?? null, source: top.source, official: top.official, url: top.url, date: top.date, also: [...new Set(say.map(x => x.r.source))].filter(x => x !== top.source).slice(0, 3), ...(say.some(x => x.missed) && status !== 'back' && { missed: true }) });
  }
  const used = new Set(players.map(p => p.url));
  return { players: players.sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name)), from: reads.filter(r => used.has(r.url)).map(({ title, url, source, date, official }) => ({ title, url, source, date, official })) };
}
export function matchdayView(state, now) {
  const M = state.matchday; if (!M?.fixtures) return null;
  const up = M.fixtures.filter(x => now - new Date(x.date) < 2.5 * 36e5), next = up[0] || null, asOf = next ? Math.min(now, +new Date(next.date)) : now;
  return { next, fixtures: up, [club.id]: weighNews(state, club.id, club.name, asOf), them: next && M.squadOf === next.opponent ? weighNews(state, 'them', next.opponent, asOf) : { players: [], from: [] }, checked: M.fixturesAt ? new Date(M.fixturesAt).toISOString() : null };
}
