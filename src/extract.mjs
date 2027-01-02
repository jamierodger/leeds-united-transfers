// Turns a feed item into: category, players, direction, linked club, stage and original source.
import { club, US, FULL, NICK, NICKWORD, BOSS, FIRST, GROUND, GROUNDWORD, whole, rx, looksUs, config, shared } from './club.mjs';
export const sources = config('sources.json'), squad = config('squad.json');
squad.players = [...squad.squad, ...squad.onLoan].map(p => p.name); // replaced by the squad book on each run
export const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ø/gi, 'o').replace(/ß/g, 'ss').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const slug = s => norm(s).replace(/ /g, '-');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = s => new RegExp(`(?<![\\p{L}\\d])${esc(s)}(?![\\p{L}\\d])`, 'gu');
const others = shared('clubs.json').filter(c => !looksUs(c)); // every club but ours
const clubs = others.map(c => { const a = c.split('|'); return { name: a[0], res: a.map(word) }; });
export const clubNames = others.flatMap(c => c.split('|'));
const cited = sources.cited.map(c => ({ ...c, re: new RegExp(c.match) }));

export const TRANSFER = /\b(transfers?|sign(?:s|ed|ing)?|loan(?:ed|s)?|bids?|offers?|move|swoop|target(?:s|ed|ing)?|linked|links|interest(?:ed)?|talks|want(?:s|ed)?|keen|eye(?:s|d|ing)?|pursuit|exit|depart(?:s|ure)?|leav(?:e|es|ing)|join(?:s|ed)?|deal|fee|contract|renewal|sell|sale|buy|release clause|medical|approach|contact made|return|radar|scouts?|scouted|keeping (?:close )?tabs|tracking|monitor(?:s|ed|ing)?|shortlist(?:ed)?|admirers?|in the (?:race|hunt)|race (?:for|to sign)|checked on)\b/i;
// A story counts as transfer talk only if its headline or address says so. Words like "offer" or "move" in a match report do not.
const HEADLINE = rx('i')`\btransfers?\b|\bsign(?:s|ing|ings)?\b|\bloan(?:ed)?\b|\bbids?\b|\bswoop\b|\btarget(?:s|ed|ing)?\b|\blinked\b|\binterest(?:ed)? (?:in|from)\b|\bpursuit\b|\bexit\b|\bleav(?:e|es|ing) (?:${US}|${GROUND})\b|\b(?:escapes?|departs?) ${US}\b|\baccepts? (?:an? |the )?(?:\w+ )?(?:offers?|bids?) (?:for|from)\b|\basking price\b|\brelease clause\b|\bsell(?:ing)?\b|\benquir|\bmedical\b(?! (?:staff|team|department))|\bjanuary (?:window|deal|move|exit)|\b(?:stay|speak|talk) to (?:rival )?clubs\b|\bin talks\b|\bset sights on\b|\bsounded out\b|\bsniff(?:s|ing)? around\b|\b(?:on|off) (?:the|${US}['’]?s?|their) radar\b|\brace (?:for|to sign)\b|\bin the hunt for\b|\bprepar(?:e|ing) (?:a )?move\b|\b(?:plot(?:s|ting)?|plan(?:s|ning)?|eye(?:s|ing)?|lin(?:e|es|ing) up|weigh(?:s|ing)? up|mull(?:s|ing)?(?: over)?|consider(?:s|ing)?|make|making|ready) (?:an? |their |his )?(?:\w+ ){0,2}(?:move|approach) for\b|\bamid\b.{0,40}\blinks\b|\brejoin(?:s|ing)?\b|\b(?:could|may|might|to|will|set to|wants to) leave\b(?! (?:the pitch|his mark|out|behind))|\bconsider\b.{0,25}\bmove\b|\bcontract talks\b|\bexplor(?:e|es|ing) (?:his|their) options\b|\brumou?rs\b`;
const NOT_STORY = /\/(?:match|injuries|finance|opinion|next-manager)\/|match-report|\/videos?\//i;
const FALSE_FRIEND = /\b(?:cup|europe(?:an)?|champions league|carabao|group|early|world cup) exit\b|\bsteward['’]?s['’]? enquir\w*|\bin (?:an? )?bid to\b|\btakes? (?:a )?swipe\b|\bsigns? off\b|\bsign of\b|\bsigned (?:shirts?|ball)|\bon target\b|\btarget (?:man|practice)\b|\bloan (?:success|form|heroics)\b|\b(?:best|greatest|finest|worst)(?:[ -]ever)? (?:transfers?|signings?)\b/gi;
const plainTitle = item => item.title.replace(FALSE_FRIEND, ' ');
// An address filed under "transfers" is not enough: some sites file everything there. The headline or address must also talk about a move.
const SLUG = /-(?:transfers?|sign(?:s|ing|ings)?|loan|bids?|swoop|targets?|linked|exit|sale|sell|enquiry|medical|clause|contract|talks|deal|pursuit|replacement)(?:-|$|\/)|-january-(?:window|move)/i;
const slugTalk = item => { const s = new URL(item.url).pathname.replace(/^.*\/(?=[^/]+\/?$)/, '-').replace(/-cup-exit|-in-a?-?bid-to/g, ''); return SLUG.test(s) || TRANSFER.test(s.replace(/-/g, ' ')); };
// The manager's own contract is news about him, not a transfer: "Smith signs new deal". "Smith signs new deal for winger" still is one.
const HIS_DEAL = rx('i')`\b${BOSS}(?:['’]s)? (?:[\w'’]+ ){0,4}?(?:sign(?:s|ed|ing)?|agree(?:s|d)?|extend(?:s|ed|ing)?|pen(?:s|ned)?) (?:(?:an?|his|new|fresh|improved|long-term|\w+-year|${US}|United|${GROUND}) )*(?:deal|contract|contact|extension|terms)\b(?! (?:for|to sign))|\b${BOSS} (?:contract|extension|deal (?:is |now |finally )*(?:announced|confirmed|signed|done))\b`;
export const bossDeal = item => HIS_DEAL.test(item.title);
export const isTransferStory = item => !bossDeal(item) && !NOT_STORY.test(item.url) && !/\b(?:predicted|player ratings|line-?ups?|team news|injury news|recap|as it happened|how to watch|tickets?)\b/i.test(item.title) && ((/\/transfers?(?:-talk)?\//.test(item.url) && (slugTalk(item) || TRANSFER.test(plainTitle(item)))) || HEADLINE.test(plainTitle(item)));
// "Everything Farke said: transfers, Smith and Jones" lists what came up. Being on that list is not a transfer link:
// some sentence about the player himself has to talk about a move.
const BOSSY = rx()`${BOSS}`, LISTS = /[^,]+, [^,]+(?:,| and | & )|\b(?:and|&)\b/;
const BOSS_SAID = rx('i')`\b(?:everything|every word)\b.{0,40}\b(?:said|says)\b|\bwhat (?:${FIRST} )?${BOSS} (?:has )?(?:said|says)\b`;
export const isRoundup = item => /\bpress conference\b|\bround-?up\b/i.test(item.title) || (BOSS_SAID.test(item.title) && LISTS.test(item.title));
const PERM = /\bpermanent(?:ly)?\b|\b(?:option|obligation) to (?:buy|sign|purchase)\b|\b(?:buy|purchase)(?:ing)? (?:option|clause|obligation)\b|\b(?:trigger|activate|exercise|take up)\w* (?:\w+ ){0,3}(?:option|clause)\b/i;
export const moveProof = (item, near) => near.some(x => norm(x) !== norm(item.title) && !norm(item.title).includes(norm(x)) && !norm(x).startsWith(norm(item.title)) && (HEADLINE.test(x) || PERM.test(x)));
// A player on loan with us is not "leaving" when the story is about signing him for good.
const GOING_BACK = rx('i')`\brecall|\bcut short\b|\bterminat|\bescapes?\b|\bearly return\b|\bbreak clause\b|\bemergency brake\b|\bsent? back\b|\breturns? to (?!${US}|${GROUNDWORD})|\bend(?:s|ing)? (?:his |the )?loan\b`;
export const mayStay = (item, near) => !GOING_BACK.test(item.title) && near.some(x => PERM.test(x));
const ABOUT = rx()`${whole(club.about)}`;
// Contract stories: new deals, renewals, expiries and players free to talk to other clubs. A tag, so they keep their main topic too.
const CONTRACT = /\bcontract(?:s|ual)?\b|\bnew (?:deal|terms)\b|\brenewals?\b|\bextends? (?:his|her)? ?(?:stay|deal)\b|\bpre-?contract\b|\bfree agents?\b|\bout of contract\b|\b(?:speak|talk) to (?:\w+ )?clubs\b|\bcommits? (?:his )?future\b/i;
export const isContract = r => CONTRACT.test(r.title) || /-contract(?:-|$|\/)/.test(r.url);
// strict: a feed of local or national news, where the club's first word usually means the city. noise: adverts dressed up as stories.
const CLUB = rx()`${whole(club.strict)}`, NOISE = /^watch .{0,90}\b(?:free|live streams?|tv channels?)\b|\blive streams?\b|\bhow to watch\b|\bcan i watch\b|\b(?:free bets?|betting (?:tips|offers?)|bet builder|promo code|sign-up offer)\b/i;
export const isNoise = item => NOISE.test(item.title);
// leedsOnly, or clubOnly: every story in the feed is about the club. titled: a loose feed, so the headline itself has to name the club.
const NOT_US = club.notUs ? new RegExp(club.notUs) : null, other = item => !!NOT_US && NOT_US.test(item.title) && !item.title.includes(club.us[0]); // another club with the same nickname
export const aboutClub = (item, src) => !item.skip && !isNoise(item) && !other(item) && (src.clubOnly || src.leedsOnly || (src.topic || src.titled ? ABOUT.test(item.title) : src.strict ? CLUB.test(item.title) || CLUB.test(item.desc) : ABOUT.test(item.title) || ABOUT.test(item.desc) || item.tags.some(t => ABOUT.test(t))));
const CALLED = rx()`\b${NICKWORD}\b|\b${BOSS}\b`;
export const namesClub = item => ABOUT.test(item.title) || CALLED.test(item.title) || squad.players.some(p => has(norm(item.title), surname(p)));

const STOP = new Set('besides alongside israel israeli ajax brazil argentina scotland wales ireland swedish norwegian danish belgian moroccan nigerian what why today now should whereas having did does has have is was were are although despite since because given like amid only even still both another also yes no so now then there here that this these those it he she they we you if unlike without between under over again once let the a an and but for if in on at of to from with as after before when while why how what who will would could his her their our new old former united road premier league championship bundesliga serie ligue la liga world cup fa efl club football sport sports news transfer transfers january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday england english german germany french france spanish spain italian italy portuguese portugal dutch brazilian striker winger midfielder defender goalkeeper forward attacker star boss manager head coach meanwhile however according report reports reportedly opinion view verdict exclusive latest live city town rovers albion wanderers county fc afc athletic real president sporting director champions europa conference international saudi arabia qatar evening post christmas fans'.split(' ').concat(club.notPeople));
const NAME = /\p{Lu}[\p{L}'’-]+(?:\s+(?:(?:de|van|der|den|el|al|da|dos|di|la|le|von|ter)\s+)*\p{Lu}[\p{L}'’-]+){1,3}/gu;
const isClubText = s => clubs.some(c => c.res.some(r => (r.lastIndex = 0, r.test(s))));
const bare = w => w.toLowerCase().replace(/[’']s?$/, '');
export function namesIn(text) {
  const out = [];
  for (const [m] of text.replace(/['’]s\s+(?=\p{Lu})/gu, "'s, ").matchAll(NAME)) {
    let w = m.split(/\s+/).map(x => x.replace(/[’']s?$/, ''));
    while (w.length && STOP.has(bare(w[0]))) w.shift();
    while (w.length && STOP.has(bare(w.at(-1)))) w.pop();
    if (w.length < 2 || w.some(x => STOP.has(bare(x)) || (x.length > 3 && x === x.toUpperCase()))) continue;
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

// Names used only to compare ("a better record than Lamine Yamal", "like Raphinha") are not what the story is about.
const COMPARED = n => new RegExp(`(?:\\b(?:than|like|only|alongside|such as|similar to|compared (?:to|with)|behind|the next|ahead of|replac(?:e|ing))\\s+(?:\\p{L}+\\s+){0,2}?)${esc(n)}`, 'iu');
// "Same agent as Lamine Yamal", "as good as Saka": named in the headline, but only to describe someone else.
const SAME = n => new RegExp(`\\b(?:(?:same|shares?|shared)\\b[^.,:]{0,30}\\b(?:as|with)|as \\p{L}+ as|agent (?:of|to|for)|(?:brother|cousin|son|friend|team-?mate|compatriot) of)\\s+(?:\\p{L}+\\s+){0,2}?${esc(n)}`, 'iu');
// Players known by one name ("Richarlison"): in the address, and written with a capital several times in the text.
const mononyms = item => { const path = norm(decodeURIComponent(new URL(item.url).pathname.split('/').filter(Boolean).pop() || '')).split(' '), text = `${item.desc} ${item.body}`;
  return [...new Set(path)].filter(w => w.length > 5 && !STOP.has(w)).map(w => w[0].toUpperCase() + w.slice(1)).filter(w => (text.match(new RegExp(`(?<!\\p{Lu}[\\p{L}'’-]+ )(?<![\\p{L}])${w}(?![\\p{L}]| \\p{Lu})`, 'gu')) || []).length >= 3 && !new RegExp(`(?<![\\p{L}])${w.toLowerCase()}(?![\\p{L}])`, 'u').test(text) && !isClubText(w) && !cited.some(c => c.re.test(w))); };
// Candidate subjects, best first. known = names already tracked, so "Nmecha wanted" works on its own.
export function subjects(item, known = []) {
  const slugged = norm(new URL(item.url).pathname), T = norm(item.title), D = norm(item.desc), U = slugged, body = item.body.slice(0, 5000), B = norm(body.slice(0, 2500)), G = item.tags.map(norm);
  const all = new Map();
  for (const n of [...namesIn(item.title), ...namesIn(item.desc), ...namesIn(body.slice(0, 2500)), ...item.tags.filter(t => /^\p{Lu}\S+ (?:\S+ )?\p{Lu}\S+$/u.test(t)).flatMap(namesIn), ...mononyms(item), ...known, ...squad.players]) {
    const a = alias(n), k = norm(a); if (!all.has(k) && !ignored.has(k)) all.set(k, a);
  }
  const res = [], lines = sentences([item.title, item.desc, body].join('. '));
  for (const [k, name] of all) {
    const s = surname(name), full = has(T, k) || has(D, k) || has(U, k) || has(B, k) || G.includes(k);
    const rare = s.length > 4 && !['james', 'wilson', 'joseph', 'johnson', 'smith', 'brown', 'jones', 'williams', 'page', 'young', 'taylor', 'white', 'green', 'king'].includes(s);
    if (!full && !(rare && (has(T, s) || has(U, s)))) continue;
    if (SAME(name).test(item.title) || SAME(name.split(' ').slice(1).join(' ') || name).test(item.title)) continue;
    // Someone else with the same surname: "Danny Mills" is not our Callum Mills.
    if (!full && [...item.title.matchAll(new RegExp(`(\\p{Lu}[\\p{L}'’-]+)\\s+${esc(name.split(' ').slice(1).join(' ') || name)}(?![\\p{L}])`, 'gu'))].some(m => !STOP.has(bare(m[1])) && !isClubText(m[1]) && norm(m[1]) !== k.split(' ')[0] && k.split(' ').length > 1)) continue;
    // Someone else with the same surname in this story, such as Daniel James and Lebron James.
    const near = lines.filter(x => has(norm(x), s)), aside = near.length && near.every(x => COMPARED(name).test(x) || COMPARED(name.split(' ').slice(1).join(' ') || name).test(x));
    const tied = near.filter(x => x !== item.title && wantedByUs([x])).length, first = has(norm(sentences(item.desc)[0] || ''), k) || has(norm(sentences(body)[0] || ''), k), chance = has(T, k) || has(T, s) || has(U, k) || has(U, s);
    const score = (has(T, k) || has(T, s) ? 6 : 0) + (has(U, k) || has(U, s) ? 5 : 0) + (G.includes(k) ? 2 : 0) + (has(D, k) ? 3 : 0) + Math.min(5, ` ${B} `.split(` ${s} `).length - 1) + (first ? 4 : 0) + Math.min(3, inSquad(name) ? near.filter(x => x !== item.title && HEADLINE.test(x)).length : tied * 2) - (aside && !has(U, k) ? 6 : 0);
    if (score >= 4 && (near.some(x => TRANSFER.test(x)) || (has(U, s) && TRANSFER.test(item.title)))) res.push({ name, score, near, chance, first });
  }
  const ranked = res.sort((a, b) => b.score - a.score).filter((x, i, a) => !a.slice(0, i).some(y => norm(y.name).includes(norm(x.name)) || norm(x.name).includes(norm(y.name))));
  // Named in the headline or address: those are the subjects. Otherwise accept one clear favourite, if the headline teases a player.
  // A headline that already names someone ("Garnacho wants to leave") is not hiding a name, so nobody else in the text is its subject.
  const said = namesIn(item.title).some(n => !BOSSY.test(n) && !SAME(n).test(item.title)) && !isOpinion(item);
  // Match reports often carry a scorer's name in the address. If the headline names someone else, a sentence must link him with a move.
  const named = ranked.filter(x => x.chance && (!said || has(T, surname(x.name)) || x.near.some(y => HEADLINE.test(y))));
  if (named.length) return named.slice(0, 3);
  return !said && (isTease(item.title) || (ranked[0]?.first && G.includes(norm(ranked[0].name)) && !namesIn(item.title).some(n => !BOSSY.test(n)))) && ranked[0] && ranked[0].score >= (ranked[0].first && G.includes(norm(ranked[0].name)) ? 1.1 : 1.4) * (ranked[1]?.score ?? 0) ? [ranked[0]] : [];
}
export const isTease = t => /\b(?:attacker|striker|forward|midfielder|defender|winger|goalkeeper|keeper|(?:left|right|full|centre)-back|player|star|ace|loanee|target|playmaker|sensation|youngster|teenager|wonderkid|starlet|signing|arrival|figure|man)\b/i.test(t);
// For someone who is not ours, the text must tie them to us as a possible signing.
const TIED = rx('i')`\b(?:${US}|${NICKWORD}|${BOSS}|${GROUND})\b.{0,90}\b(?:sign|target|interest|want|keen|talks|enquir|pursu|ey(?:e|ing)|link|bid|approach|contact|monitor|track|return|consider|list|offer|scout|radar|tabs|race|hunt|admir|look at|watch)|\b(?:sign|target|interest|link|move|talks|bid|join|return|scouts?|radar|race|hunt|sights)\w*\b.{0,70}\b(?:${US}|${NICKWORD}|${GROUND})\b`;
// "A move for Leeds striker Smith" is about our player going, not about anyone coming here.
const OUR_MAN = rx('gi')`\b(?:${US}|${NICKWORD})(?:['’]s?)? (?:star|ace|striker|winger|midfielder|defender|goalkeeper|keeper|forward|attacker|playmaker|hitman|captain|hotshot|talisman|frontman|sensation|(?:left|right|full|centre)-back)s?\b(?! (?:targets?|search|hunt|links?|chase|move|pursuit|bid|swoop|deal|role|signing|race)\b)`;
export const wantedByUs = near => near.some(x => TIED.test(x.replace(OUR_MAN, ' ')));
// A club only counts when the words around it are about a move, not about a match.
const PLAYED = /(?:\b(?:vs?|versus|against|fac(?:e|es|ed|ing)|beat(?:s|ing)?|play(?:s|ed|ing)?|host(?:s|ed|ing)?|take(?:s)? on|taking on|clash with|(?:trip|travel(?:s|ling)?|visit|journey|defeat|loss|lost) to|(?:win|victory) (?:over|at|against)|defeat (?:by|at)|draw (?:with|at)|(?:game|match|display|tie|fixture) (?:at|with|v))\.?)\s+(?:the\s+|\p{Lu}[\p{L}’']+\s+)?$/iu;
// Where he used to be: "after four years at Wolfsburg", "signed from Udinese".
const BEFORE = /\b(?:spell|stint|time|years?|seasons?|career|debut|days|academy|teammates?) (?:at|with|for|in)\s+(?:the\s+|\p{L}+\.?\s+)?$|\b(?:former|ex)[- ](?:\p{L}+\s+)?$|\b(?:signed|arrived|joined|came|signing|arrival|switch|move)\b[^.]{0,25}\bfrom\s+(?:\p{L}+\s+)?$/iu;
const VENUE = /^\s*(?:Park|Road|Stadium|game|match|clash|tie|trip|fixture|test|defeat|win)\b/i;
const MOVE = /\b(?:join|sign|mov(?:e|ing)|switch|transfer|interest|want|keen|ey(?:e|ing)|target|bid|offer|approach|pursu|link|talks|admir|monitor|track|loan|swap|suitor|consider|future|leav|sell|sale|buy|clause|return|option)/i;
const TO_THEM = /(?:\bjoin(?:s|ing|ed)?|\bsign(?:s|ed|ing)? for|\b(?:move|switch|transfer|loan|exit|sold|sale|return|moving) to|\b(?:bids?|offers?|interest|approach|enquiry|call) from|\b(?:wanted|targeted|pursued|chased|tracked|monitored|signed|approached|eyed) by|\blinked with(?: an? (?:\p{L}+ )?(?:move|switch) to)?)\s+(?:the\s+|\p{Lu}[\p{L}’']+\s+)?$/iu;
const THEY_WANT = /^\s+(?:(?:are|have|is|has|were|remain) )?(?:want|keen|ey(?:e|ing)|interested|target|plot|prepar|bid|consider|hold(?:ing)? talks|track|monitor|pursu|hop(?:e|ing) to sign|ready to (?:sign|bid)|made (?:an? )?(?:bid|offer|approach))/i;
// rivals: teams we have just played or are about to play. They are named in nearly every story, so they need clear proof.
// "Benfica's Jakub Kaminski is another target": that club belongs to someone else.
export function clubFor(item, near, { rivals = [], own = false, name = '' } = {}) {
  const other = b => { const m = b.match(/^\s?['’]s (?:\p{Ll}+ ){0,2}(\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)?)/u); return own && !!m && !has(norm(name), norm(m[1]).split(' ').pop()); };
  const tally = new Map(), add = (text, w) => {
    for (const c of clubs) { const rival = rivals.some(r => norm(r).includes(norm(c.name)) || norm(c.name).includes(norm(r)));
      for (const r of c.res) for (const m of text.matchAll(new RegExp(r.source, r.flags.includes('g') ? r.flags : r.flags + 'g'))) {
        const a = text.slice(Math.max(0, m.index - 80), m.index), b = text.slice(m.index + m[0].length, m.index + m[0].length + 80);
        if (PLAYED.test(a) || VENUE.test(b) || other(b) || (own && BEFORE.test(a))) continue;
        if (rival ? !(TO_THEM.test(a) || THEY_WANT.test(b)) : own && !MOVE.test(a + ' ' + b)) continue;
        tally.set(c.name, (tally.get(c.name) || 0) + w); } } };
  add(item.title, 3); near.slice(0, 10).forEach(x => add(x, 1));
  // The site's own labels settle a tie, but never name a club on their own.
  for (const t of item.tags || []) for (const c of clubs) if (tally.has(c.name) && clubNames.some(n => norm(n) === norm(t).replace(/ football club$/, '') && c.res.some(r => (r.lastIndex = 0, r.test(n))))) tally.set(c.name, tally.get(c.name) + 1);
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
const IN = rx()`\b(?:joins?|joined|signs? for|signed for|(?:move|switch|transfer) to|returns? to|unveiled (?:at|by)) (?:${US}|${NICK})\b|\b${FULL}(?: have| has)? (?:sign(?:ed|s)?|recall(?:ed|s)?|unveil(?:ed|s)?) |\b${FULL}\b.{0,20}\b(?:complet|seal|confirm|announc)\w*\b.{0,40}\b(?:signing|arrival|capture|return) of\b`;
const OUT = rx('u')`\b(?:leaves?|departs?|exits?) (?:${US}|${GROUND}|the club)\b|\b(?:joins?|joined|signs? for|signed for|completes? (?:move|switch|transfer|loan(?: move)?) to|sealed? (?:move|switch) to) (?!${US}|${NICK})\p{Lu}|\b${FULL}\b.{0,20}\bconfirm\w*\b.{0,40}\b(?:exit|departure|sale) of\b`;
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
export const isOpinion = item => /^\W*(?:MOT )?(?:view|opinion|verdict|vote)\b|^\p{Lu}[\p{L}'’-]+ \p{Lu}[\p{L}'’-]+: ['‘"“]|\b(?:pundit|laugh|reacts?|adamant|predict(?:s|ion)?|warning|would be crazy|tongue-in-cheek|really thinks|swipe|fans will|would love|should (?:sign|sell|buy))\b/iu.test(item.title);
// Ratings: your starting figure from sources.json, nudged by results as the tracker learns.
// A site whose transfer headlines often do not match their stories loses up to 10 points.
let learned = {}, honest = {};
export const setLearned = m => { learned = m; };
export const setHonesty = m => { honest = m; };
export const headlinePenalty = name => { const h = honest[name]; return h && h.n >= 10 ? Math.min(0.1, 0.4 * h.bad / (h.n + 8)) : 0; };
export const baseReliability = name => [...sources.feeds, ...sources.links, ...sources.cited].find(s => s.name === name)?.reliability ?? 0.25;
export const reliability = name => { const b = baseReliability(name); return b === 1 ? 1 : Math.max(0.05, Math.min(0.97, b + (learned[name] || 0) - headlinePenalty(name))); };
const isKnown = n => [...sources.feeds, ...sources.links].some(s => norm(s.name) === norm(n)) || cited.some(c => !c.found && c.re.test(n));
export const isKnownOutlet = isKnown;
const NOT_OUTLET = rx()`^(?:The Rest|Sofascore|FotMob|Opta|WhoScored|Wikipedia|Transfermarkt|Instagram|Twitter|${US}|${BOSS}|${FIRST}|${GROUNDWORD}|Premier|Championship|Bundesliga|Serie|La Liga|Sources?|He|She|They|It|This|That|January|Christmas|England|Germany|France|Spain|Italy|Portugal)\b`;
export const looksLikeOutlet = n => !isClubText(n) && !ignored.has(norm(n)) && !NOT_OUTLET.test(n);
export const foundOutlets = () => cited.filter(c => c.found).map(c => c.name);
export function setFound(names) {
  for (let i = cited.length; i--;) if (cited[i].found) cited.splice(i, 1);
  for (const n of names) if (!isKnown(n)) cited.push({ name: n, re: new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'u'), found: true });
}
