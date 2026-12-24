// Turns a feed item into: category, players, direction, linked club, stage and original source.
import { readFileSync } from 'node:fs';
const load = f => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url)));
export const sources = load('sources.json'), squad = load('squad.json');
squad.players = [...squad.squad, ...squad.onLoan].map(p => p.name); // replaced by the squad book on each run
export const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ø/gi, 'o').replace(/ß/g, 'ss').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const slug = s => norm(s).replace(/ /g, '-');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = s => new RegExp(`(?<![\\p{L}\\d])${esc(s)}(?![\\p{L}\\d])`, 'gu');
const clubs = load('clubs.json').map(c => { const a = c.split('|'); return { name: a[0], res: a.map(word) }; });
const cited = sources.cited.map(c => ({ ...c, re: new RegExp(c.match) }));

export const TRANSFER = /\b(transfers?|sign(?:s|ed|ing)?|loan(?:ed|s)?|bids?|offers?|move|swoop|target(?:s|ed|ing)?|linked|links|interest(?:ed)?|talks|want(?:s|ed)?|keen|eye(?:s|d|ing)?|pursuit|exit|depart(?:s|ure)?|leav(?:e|es|ing)|join(?:s|ed)?|deal|fee|contract|renewal|sell|sale|buy|release clause|medical|approach|contact made|return)\b/i;
const LEEDS = /\bLeeds\b|\bLUFC\b|\bElland Road\b/;
const RULES = [
  ['Stadium', /stadium|elland road (?:expansion|redevelopment|plans|work|capacity)|planning (?:permission|application|committee)|capacity (?:increase|boost)/i],
  ['Ownership and money', /\b49ers\b|owners?(?:hip)?\b|invest(?:or|ment|s)|takeover|\bstake\b|chairman|marathe|\bPSR\b|\bprofit|\bfinanc|\baccounts\b|sponsor|\bboard\b/i],
  ['Manager and staff', /farke.{0,40}(?:contract|future|sack|job|deal)|(?:contract|future).{0,30}farke|sporting director|new coach|head of recruitment/i],
  ['Injuries and team news', /injur|team news|doubt(?:s|ful)|ruled out|fitness|predicted (?:xi|line)|line-?ups?|training/i],
  ['Women and academy', /\bwomen\b|under-?(?:18|21)s?|\bU(?:18|21)s?\b|academy/i],
  ['Matches', /\bvs?\b|match|ratings|\d-\d|preview|prediction|boxing day|verdict/i]
];
export function categorise(item) {
  const t = item.title;
  if (/\btransfers?\b|\bsign(?:s|ing)\b|\bjanuary (?:window|deal|move|signing)/i.test(t) || /\/transfers?\//.test(item.url)) return 'Transfer talk';
  return RULES.find(([, re]) => re.test(t))?.[0] ?? (/\/finance\//.test(item.url) ? 'Ownership and money' : 'Other club news');
}
export const aboutLeeds = (item, src) => src.leedsOnly || LEEDS.test(item.title) || LEEDS.test(item.desc) || item.tags.some(t => LEEDS.test(t));

const STOP = new Set('the a an and but for if in on at of to from with as after before when while why how what who will would could his her their our new old former leeds united whites elland road premier league championship bundesliga serie ligue la liga world cup fa efl club football sport sports news transfer transfers january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday england english german germany french france spanish spain italian italy portuguese portugal dutch brazilian striker winger midfielder defender goalkeeper forward attacker star boss manager head coach daniel-farke meanwhile however according report reports reportedly opinion view verdict exclusive latest live city town rovers albion wanderers county fc afc athletic real president sporting director champions europa conference international saudi arabia qatar yorkshire evening post christmas new-year whites\' fans january\'s'.split(' '));
const NAME = /\p{Lu}[\p{L}'’-]+(?:\s+(?:(?:de|van|der|den|el|al|da|dos|di|la|le|von|ter)\s+)*\p{Lu}[\p{L}'’-]+){1,3}/gu;
const isClubText = s => clubs.some(c => c.res.some(r => (r.lastIndex = 0, r.test(s))));
const bare = w => w.toLowerCase().replace(/[’']s?$/, '');
export function namesIn(text) {
  const out = [];
  for (const [m] of text.matchAll(NAME)) {
    let w = m.split(/\s+/).map(x => x.replace(/[’']s?$/, ''));
    while (w.length && STOP.has(bare(w[0]))) w.shift();
    while (w.length && STOP.has(bare(w.at(-1)))) w.pop();
    if (w.length < 2 || w.some(x => STOP.has(bare(x)))) continue;
    const n = w.join(' ');
    if (!isClubText(n) && !cited.some(c => c.re.test(n))) out.push(n);
  }
  return out;
}
export const alias = n => { for (const [a, b] of Object.entries(squad.aliases)) if (norm(a) === norm(n)) return b; return n; };
const ignored = new Set(squad.ignore.map(norm));
export const inSquad = n => squad.players.some(p => norm(p) === norm(alias(n)));
let book = null;
export function setBook(b) { book = b; squad.players = Object.values(b).filter(e => e.status !== 'left').map(e => e.name); }
export const bookEntry = n => book?.[norm(alias(n))] ?? null;
export const squadFrom = html => [...new Set([...html.matchAll(/\/en\/teams\/mens\/([a-z0-9-]+)/g)].map(m => m[1]))].map(s => s.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ')).filter(n => !ignored.has(norm(n)));
// Real squad number, only for players at the club now (not incoming links or players out on loan).
export const squadNo = n => { const e = bookEntry(n); return e?.status === 'here' ? e.no ?? null : null; };
const surname = n => { const w = norm(n).split(' '); return w.slice(1).join(' ') || w[0]; };
const has = (text, s) => ` ${text} `.includes(` ${s} `);
export const sentences = t => t.split(/(?<=[.!?])\s+(?=\p{Lu}|['‘“"])/u);

// Candidate subjects, best first. known = names already tracked, so "Nmecha wanted" works on its own.
export function subjects(item, known = []) {
  const T = norm(item.title), D = norm(item.desc), U = norm(new URL(item.url).pathname), B = norm(item.body.slice(0, 2500)), G = item.tags.map(norm);
  const all = new Map();
  for (const n of [...namesIn(item.title), ...namesIn(item.desc), ...namesIn(item.body.slice(0, 2500)), ...item.tags.filter(t => /^\p{Lu}\S+ (?:\S+ )?\p{Lu}\S+$/u.test(t)).flatMap(namesIn), ...known, ...squad.players]) {
    const a = alias(n), k = norm(a); if (!all.has(k) && !ignored.has(k)) all.set(k, a);
  }
  const res = [];
  for (const [k, name] of all) {
    const s = surname(name), full = has(T, k) || has(D, k) || has(U, k) || has(B, k) || G.includes(k);
    const rare = s.length > 4 && !['james', 'wilson', 'joseph', 'johnson', 'smith', 'brown', 'jones', 'williams'].includes(s);
    if (!full && !(rare && (has(T, s) || has(U, s)))) continue;
    const score = (has(T, k) || has(T, s) ? 6 : 0) + (has(U, k) || has(U, s) ? 5 : 0) + (G.includes(k) ? 2 : 0) + (has(D, k) ? 3 : 0) + Math.min(5, ` ${B} `.split(` ${s} `).length - 1);
    const near = sentences([item.title, item.desc, item.body].join('. ')).filter(x => has(norm(x), s));
    if (score >= 5 && (near.some(x => TRANSFER.test(x)) || (has(U, s) && TRANSFER.test(item.title)))) res.push({ name, score, near });
  }
  return res.sort((a, b) => b.score - a.score).filter((x, i, a) => !a.slice(0, i).some(y => norm(y.name).includes(norm(x.name)))).slice(0, 3);
}
export function clubFor(item, near) {
  const tally = new Map(), add = (text, w) => { const t = text.replace(/\b(?:vs?|against|win over|defeat (?:to|by))\.? [\p{Lu}][\p{L} ]+/gu, ' ');
    for (const c of clubs) for (const r of c.res) { const n = (t.match(r) || []).length; if (n) tally.set(c.name, (tally.get(c.name) || 0) + n * w); } };
  add(item.title, 3); near.slice(0, 6).forEach(x => add(x, 1));
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const STAGES = [
  ['Medical', /\bmedical\b(?! (?:staff|team|department))/i],
  ['Deal agreed', /deal agreed|agree(?:d|s|ment)? (?:a |the |reached|in principle|terms|fee)|here we go|deal done/i],
  ['Bid', /\b(?:bid|offer) (?:of|made|submitted|rejected|lodged|turned down)|(?:submit|table|lodge|make|made|launch)(?:s|d|ed)? (?:an? )?(?:\S+ )?(?:bid|offer)/i],
  ['Contract talks', /new (?:contract|deal)|contract (?:extension|renewal|talks)/i],
  ['Talks', /\b(?:in|hold(?:ing)?|held|open(?:ed)?) (?:\S+ )?(?:talks|discussions)|contact made|made contact|negotiat/i]
];
const NOT_A_DEAL = /new (?:deal|contract)|extension|loan watch|round-?up|\bshirts?\b|photos|gallery|forces|\b(?:could|would|should|may|might|will|wants?|set to|close to|closing in|near(?:s|ing)?|poised|expected|hop(?:e|es|ing)|agree[sd]?|if|target|talks|medical|why|how|when|explains?|reveals?|recalls|former|ex|almost|after|since|not|deny|denies|bid|offer|interest|\d+ years)\b|\?/i;
const IN = /\b(?:joins?|joined|signs? for|signed for|(?:move|switch|transfer) to|returns? to|unveiled (?:at|by)) (?:Leeds|the Whites)\b|\bLeeds(?: United)?(?: have| has)? (?:sign(?:ed|s)?|recall(?:ed|s)?|unveil(?:ed|s)?) |\bLeeds(?: United)?\b.{0,20}\b(?:complet|seal|confirm|announc)\w*\b.{0,40}\b(?:signing|arrival|capture|return) of\b/;
const OUT = /\b(?:leaves?|departs?|exits?) (?:Leeds|Elland Road|the club)\b|\b(?:joins?|joined|signs? for|signed for|completes? (?:move|switch|transfer|loan(?: move)?) to|sealed? (?:move|switch) to) (?!Leeds|the Whites)\p{Lu}|\bLeeds(?: United)?\b.{0,20}\bconfirm\w*\b.{0,40}\b(?:exit|departure|sale) of\b/u;
// 'in' or 'out' when a headline reports a finished move for this player, otherwise null.
export function doneDir(item, name) {
  const t = item.title; if (NOT_A_DEAL.test(t) || isOpinion(item) || !has(norm(t), surname(name))) return null;
  return IN.test(t) ? 'in' : OUT.test(t) ? 'out' : null;
}
export function stage(item, near, src, done) {
  if (done) return src.id === 'official' ? 'Confirmed' : 'Reported done';
  const t = [item.title, item.desc, ...near.slice(0, 5)].join(' ');
  return STAGES.find(([, r]) => r.test(t))?.[0] ?? 'Interest';
}
export const isDenied = (item, near) => /\b(?:den(?:y|ies|ied)|not for sale|no interest|not interested|no (?:plans|intention) to|rejects? (?:claims|reports|links)|plays? down|won.t (?:sign|sell|leave))\b/i.test([item.title, item.desc, ...near.slice(0, 5)].join(' '));
export const isOpinion = item => /^\W*(?:view|opinion|verdict)\b/i.test(item.title);
export function originOf(item, src) {
  for (const text of [item.title, item.desc, item.body.slice(0, 1800)]) {
    const hit = cited.map(c => ({ c, i: text.search(c.re) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i)[0];
    if (hit && hit.c.name !== src.name) return hit.c.name;
  }
  return src.name;
}
// Ratings: your starting figure from sources.json, nudged by results as the tracker learns.
let learned = {};
export const setLearned = m => { learned = m; };
export const baseReliability = name => [...sources.feeds, ...sources.links, ...sources.cited].find(s => s.name === name)?.reliability ?? 0.25;
export const reliability = name => { const b = baseReliability(name); return b === 1 ? 1 : Math.max(0.05, Math.min(0.97, b + (learned[name] || 0))); };
const isKnown = n => [...sources.feeds, ...sources.links].some(s => norm(s.name) === norm(n)) || cited.some(c => !c.found && c.re.test(n));
export const isKnownOutlet = isKnown;
export const looksLikeOutlet = n => !isClubText(n) && !ignored.has(norm(n)) && !/^(?:Leeds|Farke|Daniel|Elland|Premier|Championship|Bundesliga|Serie|La Liga|Sources?|He|She|They|It|This|That|January|Christmas|England|Germany|France|Spain|Italy|Portugal)\b/.test(n);
export function setFound(names) {
  for (let i = cited.length; i--;) if (cited[i].found) cited.splice(i, 1);
  for (const n of names) if (!isKnown(n)) cited.push({ name: n, re: new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'u'), found: true });
}
