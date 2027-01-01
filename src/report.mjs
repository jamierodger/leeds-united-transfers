// The last match: score, scorers, stats, facts, what people said, and any records.
// Score and stats: Sky Sports' match page. Facts: worked out from league results the app already holds. Quotes and records: copied word for word from
// stories in the news list, one short line from each, with the outlet named and linked. Nothing here is written by AI.
import { readFileSync } from 'node:fs';
import { readPage, clean } from './feeds.mjs';
import { norm } from './extract.mjs';
import { articleOf } from './matchday.mjs';
import { matchId, ukDay } from './details.mjs';
import { known, skyMatch, fullTime } from './teams.mjs';
import { club, ownFile } from './club.mjs';
const DAY = 864e5, SKY = 'https://www.skysports.com';

// ---- Score, scorers and stats
// The page is read as lines of text, in order, so a change of design does not matter as long as the words stay.
export const linesOf = html => clean(html.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ¦ ')).split('¦').map(x => x.trim()).filter(x => x && x !== '.');
const STATS = { Possession: 'Possession', 'Expected goals (xG)': 'Expected goals', Shots: 'Shots', 'Shots on target': 'Shots on target', 'Big chances missed': 'Big chances missed', 'Goalkeeper saves': 'Saves', Corners: 'Corners', 'Passing accuracy': 'Passes completed', 'Fouls conceded': 'Fouls', 'Yellow cards': 'Yellow cards', 'Red cards': 'Red cards' };
export function parseStats(html) {
  const all = linesOf(html), end = all.findIndex(x => x === 'Match Stats'), head = all.slice(0, end < 0 ? all.length : end), stats = [];
  for (const [theirs, ours] of Object.entries(STATS)) {
    const i = all.findIndex((x, k) => k > end && x === theirs); if (end < 0 || i < 0) continue;
    const two = all.slice(i + 1, i + 9).flatMap(x => x.match(/(?:^|:\s*)(\d+(?:\.\d+)?%?)$/)?.[1] ?? []).slice(0, 2); if (two.length === 2) stats.push([ours, ...two]);
  }
  const from = head.findIndex(x => /\bvs\b/.test(x)), h = head.slice(Math.max(0, from)), score = [], goals = [[], []]; let who = null;
  for (let i = 0; i < h.length; i++) {
    const x = h[i];
    if (/^\d{1,2}$/.test(x) && score.length < 2) { score.push(+x); who = null; continue; } // each team's goals are listed after its score
    const name = x.match(/^(\p{Lu}[\p{L}'’.\- ]+?) \($/u); if (name && score.length) { who = { name: name[1], at: [] }; goals[score.length - 1].push(who); continue; }
    const m = who && x.match(/^,?\s*(\d{1,3}(?:\+\d+)?)['’]$/); if (m) { who.at.push({ min: m[1] }); continue; }
    if (who?.at.length && /^pen\b/i.test(x)) who.at.at(-1).pen = true; else if (who?.at.length && /^(?:og|own goal)\b/i.test(x)) who.at.at(-1).og = true;
    if (/\)/.test(x)) who = null;
  }
  const crowd = h.join(' ').match(/Attendance[:\s]*(?:Attendance)?[:\s]*(\d{1,3}(?:,\d{3})+)/)?.[1];
  // Scorers are only used when they add up to the score.
  const right = score.length === 2 && goals.every((g, i) => g.reduce((n, p) => n + p.at.length, 0) === score[i]);
  return { score: score.length === 2 ? score : null, goals: right ? goals : null, stats, ...(crowd && { crowd }) };
}

// ---- What people said
const SAID = '(?:said|says|told|added|adds|admitted|admits|explained|insisted|insists|claimed|reflected|continued|joked|wrote|revealed|reckons|believes)';
const PERSON = "(\\p{Lu}[\\p{L}'’-]+(?: \\p{Lu}[\\p{L}'’-]+){0,2})", BEFORE = new RegExp(`${PERSON} (?:also |has |later )?${SAID}\\b`, 'gu'), AFTER = new RegExp(`\\b${SAID} (?:the )?(?:[\\p{Ll}-]+ ){0,3}${PERSON}`, 'gu'), INTRO = new RegExp(`${PERSON}(?: (?:to|on|speaking|talking)\\b[^:]{2,60})?:\\s*(?:“”|$)`, 'gu'), HE = new RegExp(`\\b(?:he|the [\\p{Ll}-]+(?: [\\p{Ll}-]+)?) (?:also |then )?${SAID}\\b`, 'iu');
const NOBODY = /^(?:He|She|They|It|We|I|The|And|But|When|After|Speaking|Sky|BBC|TNT|Amazon|Premier|Championship|Post|Yorkshire|Teesside|Asked|Football|MOT|League|City|United|Town)\b/;
// "Man-of-the-match Sean Longstaff" and "Captain Ethan Ampadu" are the man, not part of his name.
const JOB = /^(?:(?:Man-of-the-[Mm]atch|Ex-[\p{L}-]+|Former|Captain|Skipper|Goalkeeper|Keeper|Defender|Midfielder|Winger|Striker|Forward|Boss|Manager|Coach|Pundit|Head|Assistant) )+/u;
// "Preston's Graham Alexander" and "Sky Sports' Jamie Redknapp" are the man, and who he is with.
const OWNER = /^(?:[\p{L}'’.-]+ )*?([\p{L}.-]+)(?:['’]s|s['’]) (?=\p{Lu})/u;
// A round-up covers several matches, so only what clearly belongs to ours is used from it.
const ROUND = /\bround[- ]?up\b/i, roundUp = (title, url = '') => ROUND.test(title || '') || ROUND.test(url);
// Speech opens after a space and closes before one, so the writer's words between two quotes are never taken for speech.
const QUOTE = /(^|[\s(:])["“](?=\S)([^"“”]{1,900}?)(?:["”](?=[\s.,;:)\]–-]|$)|$)/g, quotesIn = p => [...p.matchAll(QUOTE)].map(m => m[2].trim()).filter(x => x.length > 20), bare = p => p.replace(QUOTE, '$1“” ');
const words = s => s.split(/\s+/).filter(Boolean).length;
const SPARK = /\b(?:proud|best|brilliant|special|dream|outstanding|fantastic|unbelievable|incredible|perfect|dominant|disappoint\w*|embarrass\w*|unacceptable|deserve\w*|record|history|magnificent|excellent|amazing|love[ds]?|never|world-class|exceptional|sensational|class|worst|angry|frustrat\w*|character|pleased|happy|sorry|apologi[sz]e\w*|goals?|supporters|fans)\b/gi;
const DULL = /\b(?:transfer window|january|contract|agent|injur\w*|scan|hamstring|next (?:game|match|week)|press conference|podcast|subscribe)\b/i;
// The liveliest sentence or two, never more than 30 words and never cut in the middle of one.
export function bestLine(q) {
  const s = (q.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).map(x => x.trim()), out = [];
  for (let i = 0; i < s.length; i++) for (let j = i; j < Math.min(i + 3, s.length); j++) { const t = s.slice(i, j + 1).join(' '), n = words(t); if (n < 7 || n > 30 || DULL.test(t) || !/^[\p{Lu}\d]/u.test(t)) continue; out.push({ t: t.replace(/[,;]$/, '.'), score: (t.match(SPARK) || []).length * 3 + Math.min(n, 20) / 10 - (/^(?:And|But|So|Then|That|It|This|He|They|Because)\b/.test(t) ? 2 : 0) }); }
  return out.filter(x => x.score >= 2).sort((a, b) => b.score - a.score)[0] || null;
}
// people: everyone who could be speaking, as { name, role }. Someone else counts only when the story gives a full name.
export function quotesFrom(a, people) {
  const text = a.paras.join(' '), tail = n => norm(n).split(' ').at(-1), full = new Map(); for (const m of text.matchAll(/\p{Lu}[\p{L}'’-]+ \p{Lu}[\p{L}'’-]+/gu)) if (!NOBODY.test(m[0])) full.set(tail(m[0]), m[0]);
  const find = said => { const of = said?.match(OWNER)?.[1], raw = said?.replace(OWNER, '').replace(JOB, ''); if (!raw || NOBODY.test(raw)) return null; const t = tail(raw), us = people.filter(p => norm(p.name) === norm(raw)), by = us.length ? us : people.filter(p => tail(p.name) === t && (!raw.includes(' ') || norm(p.name)[0] === norm(raw)[0])); if (by.length === 1) return by[0]; if (by.length) return null; const n = raw.includes(' ') ? raw : full.get(t); return n ? { name: n, role: null, ...(of && { of }) } : null; };
  const named = people.filter(p => ` ${norm(a.title)} `.includes(` ${tail(p.name)} `)), only = named.length === 1 ? named[0] : null, all = only && /\b(?:every(?:thing| word)|in full|full transcript|q&a)\b/i.test(a.title), out = []; let last = null, age = 9;
  for (const p of a.paras) {
    const b = bare(p), found = [...b.matchAll(BEFORE), ...b.matchAll(AFTER), ...b.matchAll(INTRO)].map(m => find(m[1])).filter(Boolean), names = [...new Map(found.map(x => [x.name, x])).values()], qs = quotesIn(p);
    // "He said" is the person just quoted, or the one person the headline is about. Two names in one paragraph is too close to call.
    const who = names.length === 1 ? names[0] : names.length ? null : HE.test(b) || !words(b.replace(/“”/g, '')) ? (age < 2 ? last : null) || (HE.test(b) || all ? only : null) : null;
    if (names.length === 1) { last = names[0]; age = 0; } else if (names.length || words(b.replace(/“”/g, '')) > 12) { age = 9; if (names.length) last = null; } else age++;
    if (who) for (const q of qs) { const best = bestLine(q); if (best) out.push({ ...who, text: best.t, score: best.score }); }
  }
  return out;
}

// ---- Records and firsts, as reported
const FIRST = /\b(?:record (?:win|victory|defeat|run|score|crowd|attendance)|(?:set|broke|breaks|breaking|broken|equal\w*|smash\w*|shatter\w*|new) (?:a |an |the |their |his |club )*(?:[\w-]+ ){0,3}record|for the first time (?:since|in|ever)|first time (?:since|in|ever)|first [\w' -]{3,50} (?:since|in (?:the )?(?:club|their|his)\b|for the club)|(?:biggest|heaviest|longest|highest) [\w' -]{3,60}(?:since|ever|in (?:the |their )?(?:club['’]?s? )?history)|unbeaten (?:home |away |league )?(?:run|record)|(?:his|their|the club['’]s|[\p{L}]+['’]s?) first (?:[\w-]+ ){0,3}(?:defeat|win|goal|start|point)|(?:biggest|heaviest) [\w' -]{3,40} of the season|\d+(?:st|nd|rd|th) (?:goal|appearance|clean sheet|start))\b/iu;
const NOT_REC = /\b(?:transfer|signing|sign(?:ed)?|fee|£|bid|contract|deal|ticket|subscribe|odds|bet|women|under-\d+|U\d\d|next (?:game|match)|could|would|if)\b|[“”"?]/i;
export function recordsFrom(a, opponent, names = []) {
  const sure = new RegExp(`\\b(?:${[...club.us, club.nickWord, club.name.split(' ')[0], norm(opponent).split(' ')[0]].join('|')})\\b`, 'i');
  const several = roundUp(a.title, a.url), ours = s => sure.test(s) || names.some(n => { const t = norm(n).split(' ').at(-1); return t.length > 3 && ` ${norm(s)} `.includes(` ${t} `); });
  return a.paras.flatMap(p => p.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).map(s => s.replace(/\s+([,.;:])/g, '$1').trim()).filter(s => FIRST.test(s) && !NOT_REC.test(s) && words(s) >= 7 && words(s) <= 30 && /^\p{Lu}/u.test(s) && /[.!]$/.test(s) && (several ? ours(s) : sure.test(s) || /\b(?:his|their|the club|the hosts|the visitors)\b/i.test(s)))
    .map(text => ({ text, score: (/\brecord\b/i.test(text) ? 3 : 0) + (/\bsince\b|\bever\b|history|of the season/i.test(text) ? 2 : 0) + (sure.test(text) ? 1 : 0) + (/\b(?:his|their) first\b|\d(?:st|nd|rd|th) /i.test(text) ? 1 : 0) })).filter(r => r.score);
}

// ---- Facts worked out from league results
const wdl = g => g.us > g.them ? 'W' : g.us < g.them ? 'L' : 'D', when = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
// games: every league game known, oldest first, as { date, opponent, home, us, them }. whole: results are complete from this date on.
export function factsOf(x, games, { whole, since, season }) {
  const day = ukDay(x.date), i = games.findIndex(g => ukDay(g.date) === day); if (i < 0) return []; const g = games[i], out = [], us = club.short, at = g.home ? 'home' : 'away', before = games.slice(0, i), gap = d => new Date(g.date) - new Date(d) > 300 * DAY;
  const same = before.filter(q => q.home === g.home), seen = (list, test) => { const q = list.findLast(test); return q && (new Date(q.date) >= new Date(whole) ? q : null); }, line = q => `${q.us}–${q.them} ${q.home ? 'against' : 'at'} ${q.opponent} on ${when(q.date)}`;
  const big = Math.abs(g.us - g.them); let told = null;
  if (big >= 3 && g.us !== g.them) {
    const win = g.us > g.them, q = seen(same, p => win ? p.us - p.them >= big : p.them - p.us >= big), any = same.some(p => win ? p.us - p.them >= big : p.them - p.us >= big), word = win ? 'biggest' : 'heaviest', end = win ? 'win' : 'defeat';
    if (q && gap(q.date)) { told = q.date; out.push(`${us}${us.endsWith('s') ? '’' : '’s'} ${word} ${at} league ${end} since ${line(q)}.`); } else if (!any && whole === since) out.push(`${us}${us.endsWith('s') ? '’' : '’s'} ${word} ${at} league ${end} since at least ${since.slice(0, 4)}.`);
  }
  if (g.us >= 4) { const q = seen(before, p => p.us >= g.us); if (q && gap(q.date) && q.date !== told) out.push(`The first time ${us} have scored ${g.us >= 5 ? g.us + ' or more' : g.us} in a league game since ${line(q)}.`); }
  const run = (list, test) => { let n = 0; for (let k = list.length - 1; k >= 0 && test(list[k]); k--) n++; return n; }, now = games.slice(0, i + 1).filter(q => q.date >= season), home = now.filter(q => q.home === g.home);
  const wins = run(now, q => wdl(q) === 'W'), un = run(now, q => wdl(q) !== 'L'), dry = run(now, q => wdl(q) !== 'W'), clean = run(now, q => q.them === 0), lost = run(now, q => wdl(q) === 'L'), here = run(home, q => wdl(q) !== 'L');
  if (wins >= 2) out.push(`${wins} league wins in a row.`); else if (un >= 4) out.push(`Unbeaten in ${un} league games.`); if (lost >= 2) out.push(`${lost} league defeats in a row.`); else if (dry >= 4) out.push(`Without a win in ${dry} league games.`);
  if (here >= 5 && here !== un) out.push(`${here === home.length ? `Still unbeaten ${at === 'home' ? 'at home' : 'away'} in the league this season, after ${here} games` : `Unbeaten in ${here} ${at} league games`}.`);
  if (clean >= 2) out.push(`${clean} league clean sheets in a row.`);
  const met = now.filter(q => norm(q.opponent) === norm(g.opponent)); if (met.length === 2) out.push(met.every(q => wdl(q) === 'W') ? `${us} beat ${g.opponent} home and away this season.` : met.every(q => wdl(q) === 'L') ? `${g.opponent} beat ${us} home and away this season.` : `The other meeting this season finished ${met[0].us}–${met[0].them}${met[0].us > met[0].them ? ' to ' + us : met[0].us < met[0].them ? ' to ' + g.opponent : ''}.`);
  return out.slice(0, 5);
}

// ---- Collecting
const TALK = /[‘“'"][^’”'"]{6,}[’”'"]|\b(?:said|says|reacts?|reaction|verdict|every word|post-match|admits?|admission|praise\w*|raves?|hails?|boss|message|honest|statement|proud)\b/i, RECORD = /\b(?:record|first|history|milestone|unbeaten|stat|stats)\b/i;
const AHEAD = /\b(?:preview|predicted|prediction|how to watch|ahead of|transfer|tickets?|odds|tv channel|supercomputer|bookies|window|line-?up v|head-to-head|podcast)\b/i, VIDEO = /\/(?:watch|videos?)\//;
const last1 = n => norm(n).split(' ')[0];
export async function updateReport(state, items = [], { f = fetch, now = Date.now(), log = () => {} } = {}) {
  const M = state.matchday; if (!M) return; const x = [...(M.fixtures || []).slice(0, 1), ...(M.before || []), M.last].filter(q => q && !q.tbc && now > +new Date(q.date) + fullTime(q)).sort((a, b) => b.date.localeCompare(a.date))[0]; if (!x) return;
  const ko = +new Date(x.date), id = matchId(x), R = (M.reports ??= {})[id] ??= { date: x.date, match: { opponent: x.opponent, home: x.home, date: x.date, comp: x.comp, venue: x.venue || '' }, seen: {}, quotes: [], records: [] }, sheet = M.sheets?.[id], squad = Object.values(state.book || {}).filter(e => e.status === 'here').map(e => e.name);
  for (const k of Object.keys(M.reports).sort((a, b) => M.reports[b].date.localeCompare(M.reports[a].date)).slice(2)) delete M.reports[k];
  if (!R.final && (R.tries || 0) < 15 && now < ko + 5 * DAY) try {
    const at = R.sky ? { path: R.sky } : await skyMatch(x, f); if (!at?.path) throw new Error('no page found'); R.sky = at.path;
    const url = `${SKY}/football/${at.path.replace('/', '/stats/')}`, s = parseStats(await readPage(url, f)); if (!s.score) throw new Error(`not understood (${s.stats.length} stats)`);
    const flip = a => a && (x.home ? a : [a[1], a[0]]), g = flip(s.goals), theirs = sheet?.them ? [...sheet.them.xi, ...sheet.them.subs].map(p => p.name) : [];
    // An own goal is listed under the team it counted for, so its scorer is on the other side.
    const both = l => l && l.map(p => ({ ...p, name: known(p.name, p.at.some(a => a.og) ? [...theirs, ...squad] : l === g[0] ? squad : theirs) }));
    Object.assign(R, { score: flip(s.score), goals: g && { us: both(g[0]), them: both(g[1]) }, stats: s.stats.map(([k, h, a]) => [k, ...(x.home ? [h, a] : [a, h])]), crowd: s.crowd, url, at: now, final: now > ko + 4 * 36e5 && s.stats.length > 5 });
    log(`✓ Match report v ${x.opponent}: ${R.score.join('-')}, ${g ? g.flat().length + ' scorers' : 'scorers did not add up'}, ${s.stats.length} stats`);
  } catch (e) { if (now > ko + 3 * 36e5) R.tries = (R.tries || 0) + 1; log(`✗ Match report: ${e.message}`); }
  const next = (M.fixtures || []).find(q => +new Date(q.date) > ko + DAY), stop = Math.min(ko + 4 * DAY, next ? +new Date(next.date) : Infinity), opp = last1(x.opponent), nextOpp = next && last1(next.opponent), T = r => ` ${norm(r.title)} `;
  // Sky's report on the same match comes first: both managers and the man of the match are usually in it.
  const sky = R.sky && `${SKY}/football/${R.sky.replace('/', '/report/')}`, first = sky && !(sky in R.seen) ? [{ r: { title: `${x.opponent} and ${club.short}`, url: sky, source: 'Sky Sports' } }] : [], text = new Map(items.map(i => [i.url, [i.desc, i.body].filter(Boolean).join('\n')])), shut = new Set(), early = now < ko + 12 * 36e5; // Sky's report can go up late, or go up before the quotes do, so it is looked at again on the first day
  const list = (state.reports || []).filter(r => { const t = +new Date(r.date); return t > ko + fullTime(x) && t < stop && !(r.url in R.seen) && !(sky && /skysports\.com\/football\/.+\/report\//.test(r.url)) && !VIDEO.test(r.url) && !AHEAD.test(r.title) && !['Women and academy', 'Transfer talk', 'Kits'].includes(r.category) && !(nextOpp && nextOpp !== opp && T(r).includes(` ${nextOpp} `) && !T(r).includes(` ${opp} `)); })
    .map(r => ({ r, n: (T(r).includes(` ${opp} `) ? 3 : 0) + (TALK.test(r.title) ? 3 : 0) + (RECORD.test(r.title) ? 2 : 0) + (r.category === 'Matches' ? 1 : 0) + (r.source === club.official ? 1 : 0) })).filter(q => q.n >= 3).sort((a, b) => b.n - a.n || a.r.date.localeCompare(b.r.date));
  const team = [...squad.map(name => ({ name, role: club.short })), { name: club.manager, role: `${club.short} manager` }, ...(sheet?.them ? [...sheet.them.xi, ...sheet.them.subs].map(p => ({ name: p.name, role: x.opponent })) : [])];
  // Who someone is with is only said when it is the other team. In a round-up, only people from our match count.
  const placed = (q, title, url) => q.flatMap(({ of, ...k }) => { const theirs = of && opp === last1(of); return !k.role && !theirs && roundUp(title, url) ? [] : [{ ...k, role: k.role || (theirs ? x.opponent : null) }]; });
  // Lines saved before these two rules are put right as well.
  R.quotes = R.quotes.flatMap(q => { const m = q.name.match(OWNER); if (!m) return [q]; const name = q.name.replace(OWNER, ''), known1 = team.find(p => norm(p.name) === norm(name)); return placed([{ ...q, name, role: known1?.role || null, of: m[1] }], '', q.url); });
  R.records = R.records.filter(c => !roundUp('', c.url) || recordsFrom({ url: c.url, paras: [c.text] }, x.opponent, team.map(p => p.name)).length);
  let got = 0; for (const { r } of [...first, ...list]) {
    if (got >= 8 || Object.keys(R.seen).length >= 60) break;
    try {
      const a = await (shut.has(r.source) ? Promise.reject(new Error('closed to automatic readers')) : readPage(r.url, f)).then(h => { got++; return articleOf(h); }).catch(e => { // some sites only share the text in their feed
        if (/answered 4|automatically|pay|closed/.test(e.message)) shut.add(r.source); const t = text.get(r.url); if (!t || t.length < 200) throw e; return { paras: t.split(/\n+|(?<=[.!?][”"]?)\s+(?=[“"])/) }; }); a.title = r.title; a.url = r.url; if (r.url !== sky || !early) R.seen[r.url] = 1; if (!norm(a.title + ' ' + a.paras.join(' ')).includes(opp)) continue;
      const boss = a.paras.join(' ').match(new RegExp(`(?:${x.opponent.split(' ')[0]}|Tigers)[\\p{L}' ’]{0,20}(?:boss|manager|head coach) (\\p{Lu}[\\p{L}'’-]+ \\p{Lu}[\\p{L}'’-]+)`, 'u'))?.[1]; if (boss && norm(boss) !== norm(club.manager)) R.boss ??= boss;
      if (r.url === sky && /[“"]/.test(a.paras.join(' '))) R.seen[sky] = 1;
      const people = R.boss ? [...team, { name: R.boss, role: `${x.opponent} manager` }] : team, from = { source: r.source, url: r.url }, q = placed(quotesFrom(a, people), r.title, r.url).sort((m, n) => n.score - m.score), c = recordsFrom(a, x.opponent, people.map(p => p.name)).sort((m, n) => n.score - m.score);
      // A few are kept from each story, in case another outlet has the same words. At most two people are shown from one story.
      R.quotes.push(...q.filter((k, i) => q.slice(0, i).filter(z => z.name === k.name).length < 2).slice(0, 6).map(k => ({ ...k, ...from }))); R.records.push(...c.slice(0, 2).map(k => ({ ...k, ...from })));
      log(`  After the match: ${q.length} quotes, ${c.length} records [${r.source}] ${r.title.slice(0, 60)}`);
    } catch (e) { if (r.url !== sky || !early) R.seen[r.url] = 0; log(`  After the match: ${r.source} ${e.message}`); }
  }
}
// ---- For the app
const alike = (a, b) => { const A = new Set(norm(a).split(' ').filter(w => w.length > 3)), B = norm(b).split(' ').filter(w => w.length > 3); return B.filter(w => A.has(w)).length / Math.max(1, Math.min(A.size, B.length)) > 0.5; };
export function pickQuotes(list, max = 6) {
  const out = [], all = [...list].sort((a, b) => b.score - a.score), take = p => { if (out.length < max && !out.some(q => (q.url === p.url && q.name === p.name) || alike(q.text, p.text)) && out.filter(q => q.url === p.url).length < 2 && out.filter(q => q.name === p.name).length < 2) out.push(p); };
  const kind = p => !p.role ? 'other' : /manager$/.test(p.role) ? (p.role.startsWith(club.short) ? 'boss' : 'their boss') : p.role === club.short ? 'player' : 'theirs';
  for (const k of ['boss', 'player', 'their boss', 'other', 'theirs']) { const p = all.find(q => kind(q) === k); if (p) take(p); } all.forEach(take);
  return out.map(({ name, role, text, source, url }) => ({ name, ...(role && { role }), text, source, url }));
}
export function pickRecords(list, max = 3) { const out = []; for (const p of [...list].sort((a, b) => b.score - a.score)) if (out.length < max && !out.some(q => q.url === p.url || alike(q.text, p.text))) out.push(p); return out.map(({ text, source, url }) => ({ text, source, url })); }
let past = null; const history = () => past ??= (() => { try { return JSON.parse(readFileSync(ownFile('public', 'history.json'), 'utf8')); } catch { return { games: [] }; } })();
export function reportView(state, m, league, H = history()) {
  const R = state.matchday?.reports?.[m.id], now = (league?.results || []).filter(r => r.comp === club.league.name), first = now.at(-1)?.date; if (!R && !now.length) return null;
  const old = H.games.map(([date, opponent, home, us, them]) => ({ date, opponent, home: !!home, us, them })).filter(g => !first || g.date < first.slice(0, 10)), played = [...old, ...now], games = (m.us != null && m.comp === club.league.name && !played.some(g => ukDay(g.date) === ukDay(m.date)) ? [...played, { date: m.date, opponent: m.opponent, home: m.home, us: m.us, them: m.them }] : played).sort((a, b) => a.date.localeCompare(b.date));
  // With seasons missing, nothing can be said about the time before the last gap.
  const gaps = [...String(H.gaps || '').matchAll(/(\d{4})\/\d\d/g)].map(g => +g[1] + 1), since = (H.from || '2100') + '-08-01', whole = gaps.length ? Math.max(...gaps) + '-08-01' : since;
  const facts = m.comp === club.league.name && m.us != null ? factsOf(m, games, { whole: old.length ? whole : '2100-01-01', since, season: first?.slice(0, 10) || '' }) : [];
  return { ...(R?.match?.venue && { venue: R.match.venue }), ...(R?.score && { goals: R.goals, stats: R.stats, ...(R.crowd && { crowd: R.crowd }), url: R.url }), facts, quotes: pickQuotes((R?.quotes || []).map(q => q.name === R.boss ? { ...q, role: `${m.opponent} manager` } : q)), records: pickRecords(R?.records || []) };
}
