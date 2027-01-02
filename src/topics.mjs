// Decides what a story is about. Clear signs are used first. Anything unclear goes to a small model that learns from
// config/lessons.json (headlines marked by hand), from the owner's corrections, and from stories where the rules and the AI reader agreed.
import { club, US, BOSS, GROUND, low, rx, lessonsOf } from './club.mjs';
import { squad, clubNames, namesIn, inSquad, isTransferStory, bossDeal, namesClub, isRoundup } from './extract.mjs';
export const TOPICS = ['Transfer talk', 'Matches', 'Injuries and team news', 'Players', 'Manager and staff', 'Kits', 'Stadium', 'Ownership and money', 'Women and academy', 'Fans and community', 'Premier League', 'Other club news'];
const plain = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/g, "'");
const us = low(US), boss = low(BOSS), ground = low(GROUND), also = k => club.topics[k].map(w => '|' + w).join(''); // headlines are put in small letters first
const SURE = [
  ['Women and academy', rx()`\bwomen(?:'s)?\b|\bwsl\b|\bunder-?(?:18|21|23)s?\b|\bu(?:18|21|23)s?\b|\bacademy\b|\byoungsters?\b.{0,30}\btrial\b${also('youth')}`],
  ['Fans and community', rx()`\bticket(?:s|ing)?\b(?! (?:to|into) (?:europe|the))|\bfoundation\b|\bcharity\b|\bfood ?bank\b|\bchildren's hospital\b|\bmeal deal\b|\b(?:matchday )?programmes?\b|\broadworks\b|\bsupporters? (?:information|travelling|raise|club)|\binformation for supporters\b|\bfpl\b|\bfantasy (?:football|premier)|\bsupporters'? trust\b|\banti-bullying\b|\bpodcast\b|\bchristmas (?:day|list|light)\b|\bbox to box\b|\bin(?:to)? the vault\b|\bfrom the vault\b|\bgoals against\b|\bcult heroes\b|\bin the \d+(?:st|th) century\b|\bon this day\b|\byears on\b|\bfestive cheer\b|\bnostalgia\b|\bfans? (?:information|guide)\b${also('fans')}`],
  ['Stadium', rx()`\b(?:${ground}|west stand|north stand|stadium)\b.{0,60}\b(?:expansion|redevelop\w*|transform\w*|planning|capacity|land sale|blueprint|construction|building work|seater?)\b|\b(?:expansion|redevelop\w*|transform\w*|planning permission|capacity)\b.{0,50}\b(?:${ground}|stadium|stand)\b|\bstadium (?:plans?|work|project|update|vote|funding)\b|\bcouncil\b.{0,40}\bstadium\b`],
  ['Ownership and money', rx()`\b(?:club|${us}|new|co-?) ?owners?(?:hip)?\b|\btakeover\b|\bpsr\b|\b(?:club|annual|financial) accounts\b|\bprofit and loss\b|\b(?:shirt|kit|main|sleeve|principal) (?:sponsor|partner)|\bstake in (?:${us}|the club)\b|\bspot on off the pitch\b|\bwage bill\b|\btransfer (?:budget|kitty)\b.{0,25}\brevealed\b${also('money')}`],
  // New shirts and leaks. Shirt numbers, kit men and swapped shirts are not kit news, and sponsor deals are money (above).
  ['Kits', /\badidas\b|\b(?:home|away|third|fourth|goalkeeper|gk|training|pre-?match|retro|leaked|anniversary|limited[- ]edition|(?:20)?\d\d ?[\/-] ?(?:20)?\d\d)\b.{0,25}\b(?:kits?|shirts?|jerseys?|strip)\b(?! ?(?:numbers?|man|men|room|swap|sponsors?|off)\b)|\b(?:new|next season's)\b.{0,20}\b(?:kits?|jerseys?)\b(?! ?(?:man|men|room)\b)|\b(?:kits?|shirts?|jerseys?)\b(?! ?(?:numbers?|man|men|room|swap)\b).{0,40}\b(?:leak\w*|designs?|launch\w*|unveil\w*|colou?rs?|colou?rways?|on sale|release dates?)\b|\b(?:leak\w*|launch\w*|unveil\w*)\b.{0,40}\b(?:kits?|shirts?|jerseys?)\b(?! ?(?:numbers?|man|men|room|swap)\b)/]
];
const NEXT = [
  ['Matches', /\b(?:win|victory|loss|defeat|draw|fightback) (?:over|vs|against|at|to|v) |\b\d ?[-–] ?\d\b|\bbeat(?:s|en)?\b|\b(?:own[ -]goals?|motd|red card|sending off|late (?:goals?|winner|strike|show)|penalty (?:decision|call|shout)|var)\b|\boff-camera\b|\b(?:previews?|relish\w*) .{0,30}\bclash\b|\bverdict\b|\bfull-?time report\b|\bplayer ratings\b|\bhighlights\b|\bhead-to-head\b|\bmatch (?:report|preview|thread)\b|\bofficials announced\b|\breferee\b|\bbroadcast (?:selections?|picks?)\b|\bfixture changes?\b|\bplayer of the match\b|\b(?:what channel|how to watch)\b/],
  ['Injuries and team news', /\binjur|\bteam news\b|\bdoubtful\b|\binjury doubts?\b|\bruled out\b|\bpredicted (?:xi|line-?up)|\bline-?ups?\b(?! changes)|\bstarting xi\b|\bsuspen(?:ded|sion)\b|\breturn dates?\b|\bgives? (?:\w+ )?updates? on\b(?!.{0,60}\b(?:contract|future|transfers?|stadium|takeover)\b)|\b(?:risk|cusp of|facing|face|serve|given|picks? up)\b.{0,25}\bbans?\b|\bnames? (?:his |the )?(?:side|xi|team)\b/],
  ['Manager and staff', rx()`\bex-${us} coach\b|\b${boss}\b.{0,40}\b(?:contract|future|sack(?:ed|ing)?|job|new deal|manager of the month|replacement)\b|\b(?:contract|future|sack\w*)\b.{0,30}\b${boss}\b|\bsporting director\b|\bnew coach\b|\bhead of recruitment\b|\bcoaching staff\b`]
];
// Signs that leave no doubt it is about a match, whoever is named or speaking: ratings, reports, and what was said after the whistle.
const CLEAR = /\bplayer ratings\b|\b(?:match|full-?time) report\b|\bpost[- ]?match\b|\bdoubles? (?:[a-z]+'? ){0,3}lead\b|\bpulls? one back\b|\bequali[sz]es\b|\bscores? against\b|\b(?:verdict|reaction|mentality)\b.{0,15}\b(?:on|after|to)\b (?:\S+ ){0,3}(?:win|defeat|loss|draw|victory)\b|\b[a-z]+ \d+,? (?:v |vs )?[a-z]+(?: [a-z]+)? \d+ ?[:–-]|\b\d ?[-–] ?\d (?:win|defeat|loss|draw|victory|rout|thrashing|battering|hammering)\b/;
// "Leeds 3 Hull 1: ..." is always the report, and "predicted XI" is always team news, whatever else the headline mentions.
const SCORELINE = /^[a-z'. ]+ \d+,? (?:v |vs )?[a-z'. ]+ \d+ ?[:–-]/, PREDICTED = /\bpredicted (?:[a-z]+ ){0,3}(?:xi|line-?ups?|team)\b/;
const GENERIC = /^(?:premier league|every premier league|boxing day talking points|hits and misses|papers|transfer news live)\b|\b(?:10|ten) (?:talking points|things)\b|\bacross the (?:league|weekend)\b|\beach premier league club\b/;
// Players and clubs are read as "a player" and "a club", so what it learns about one Hull match works for the next opponent too.
const clubRe = new RegExp("\\b(?:" + clubNames.map(n => plain(n).replace(/[^a-z0-9' -]/g, '')).filter(n => n.length > 3).sort((a, b) => b.length - a.length).join('|') + ")\\b", 'g');
const words = item => {
  let s = plain(item.title); for (const p of squad.players) { const n = plain(p), last = n.split(' ').slice(1).join(' '); s = s.split(n).join(' xplayer '); if (last.length > 4) s = s.replace(new RegExp(`\\b${last.replace(/[^a-z' -]/g, '.')}\\b`, 'g'), ' xplayer '); }
  const t = s.replace(clubRe, ' xclub ').replace(/[^a-z0-9' -]/g, ' ').split(/\s+/).map(w => w.replace(/^['-]+|['-]+$/g, '').replace(/'s$/, '')).filter(w => w.length > 1).map(w => /^\d+-\d+$/.test(w) ? 'xscore' : /\d/.test(w) ? 'xnum' : w), out = [...t];
  for (let i = 1; i < t.length; i++) out.push(t[i - 1] + '_' + t[i]); return new Set(out);
};
const squadless = t => new Set(namesIn(t).filter(n => !inSquad(n)).map(plain));
// Capitalised pairs in youth and women's headlines that are not people: the training ground, a cup round, a region.
const PLACE = /\b(?:arch|round|midlands|road|park|stadium|women|cup|league)\b/;
// A word-count model (naive Bayes). Small, quick, and the same input always gives the same answer.
export function train(lessons) {
  const count = {}, docs = {}, all = new Map(), juniors = new Set(); let n = 0;
  for (const { title, topic, w = 1 } of lessons) { if (!TOPICS.includes(topic) || topic === 'Other club news') continue; if (topic === 'Women and academy') for (const x of squadless(title)) if (!PLACE.test(x)) juniors.add(x); const c = count[topic] ??= new Map(); docs[topic] = (docs[topic] || 0) + w; n += w; for (const x of words({ title })) { c.set(x, (c.get(x) || 0) + w); all.set(x, (all.get(x) || 0) + w); } }
  return { count, docs, n, all, juniors };
}
// Each word counts for a topic by how much more often it appears there than anywhere else. Topics with few lessons lean on the average.
export function guess(model, item, may = () => true) {
  const ws = [...words(item)].filter(w => model.all.has(w)), K = 6, score = Object.keys(model.docs).filter(may).map(t => { let s = Math.log((model.docs[t] + 4) / model.n); for (const w of ws) { const base = (model.all.get(w) + 0.5) / (model.n + 1); s += Math.log(((model.count[t].get(w) || 0) + K * base) / (model.docs[t] + K) / base) * (w.includes('_') ? 0.6 : 1); } return [t, s]; }).sort((a, b) => b[1] - a[1]);
  return { topic: score[0]?.[0], margin: score.length > 1 ? score[0][1] - score[1][1] : 0, known: ws.length };
}
const seed = lessonsOf();
export const lessonFor = title => lessons.find(l => l.title === title)?.topic ?? null;
export const lessons = Object.entries(seed).flatMap(([topic, a]) => a.map(title => ({ title, topic })));
let model = train(lessons), exact = new Map();
// extra: what it has learned since. The owner's corrections count most, and always win for that exact story.
export function setLessons(extra = []) { model = train([...lessons, ...extra.map(l => ({ ...l, w: l.by === 'owner' ? 4 : 0.5 }))]); exact = new Map(extra.filter(l => l.by === 'owner').map(l => [l.title, l.topic])); }
const WOMEN = rx('i')`^.{0,220}\b(?:${low(club.name)} women|under-(?:18|21)s|\bu21s?|\bu18s?)\b`, BOSSY = rx()`\b${boss}\b`;
// ours: false when neither the club nor anyone at it is named. transfer: true when the headline is about a move.
export function topicOf(item, { transfer = false, ours = true, using = model } = {}) {
  if (exact.has(item.title)) return { topic: exact.get(item.title), sure: true, by: 'owner' };
  const t = plain(item.title), hit = list => list.find(([, re]) => re.test(t))?.[0];
  // Women's and academy players and coaches: named in the address or opening lines, or in a story already known to be about them.
  if (/\/women|womens?-|-u(?:18|21|23)s?-/.test(item.url || '') || WOMEN.test(plain(item.desc)) && !BOSSY.test(t) || [...squadless(item.title)].some(n => using.juniors.has(n))) return { topic: 'Women and academy', sure: true };
  const first = hit(ours ? SURE : SURE.filter(([k]) => k !== 'Kits')); if (first && !(transfer && first !== 'Women and academy')) return { topic: first, sure: true };
  if (transfer) return { topic: 'Transfer talk', sure: true };
  if (SCORELINE.test(t)) return { topic: 'Matches', sure: true };
  if (bossDeal(item)) return { topic: 'Manager and staff', sure: true };
  if (ours && PREDICTED.test(t)) return { topic: 'Injuries and team news', sure: true };
  const next = hit(NEXT); clubRe.lastIndex = 0;
  if (GENERIC.test(t) || (!ours && next !== 'Injuries and team news' && (clubRe.test(t) || /\bpremier league\b|\b(?:efl|fa|carabao) cup\b|\bopta\b/.test(t)))) return { topic: 'Premier League', sure: GENERIC.test(t) }; if (next === 'Injuries and team news' && /\bfans\b|\bverdict\b/.test(t)) return { topic: 'Matches', sure: false }; if (CLEAR.test(t) && !/\bfans\b/.test(t) && (!next || next === 'Matches')) return { topic: 'Matches', sure: true }; if (next) return { topic: next, sure: next !== 'Matches' };
  const g = guess(using, item, t => (using.docs[t] || 0) >= 20 && t !== 'Women and academy');
  if (!g.known) return { topic: 'Other club news', sure: false };
  return { topic: g.topic === 'Transfer talk' ? 'Other club news' : g.topic, sure: g.margin > 5, margin: g.margin };
}
// The usual way in: works out the headline signs itself.
export const topicFor = (item, transfer = isTransferStory(item) && !isRoundup(item)) => topicOf(item, { transfer, ours: namesClub(item) || item.source === club.official });
