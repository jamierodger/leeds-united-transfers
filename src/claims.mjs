// Checks what a story really says, so a clickbait headline is not taken at its word.
// 1. credit(): who is the claim from? An outlet only counts if a sentence says it reported this, not because it is mentioned.
// 2. kindOf(): is it a report, an opinion, a pundit chatting, or an "if"?
// 3. shutDown(): does the text say the move is not happening?
// 4. leaving(): does it really say one of our players may go, or is it about cover for him, or a new contract?
import { norm, sources, sentences, isOpinion, foundOutlets, looksLikeOutlet, squad } from './extract.mjs';
import { US, NICK, BOSS, low, rx } from './club.mjs';
const outlets = sources.cited.map(c => ({ name: c.name, src: `(?:${c.match})` }));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), W = `(?:[\\p{L}\\d'’.-]+\\s+){0,5}?`;
const SAYS = `(?:report(?:s|ed|ing)?|explain(?:s|ed)?|back(?:s|ed)? up|pick(?:s|ed)? up|carr(?:y|ies|ied)|cover(?:s|ed)?|not(?:es|ed)|detail(?:s|ed)?|highlight(?:s|ed)?|insist(?:s|ed)?|ask(?:s|ed)?|claim(?:s|ed|ing)?|understands?|reveal(?:s|ed)?|state[sd]?|suggest(?:s|ed)?|writes?|wrote|add(?:s|ed)?|believes?|share[sd]?|confirm(?:s|ed)?|relay(?:s|ed)?|name[sd]?|say(?:s)?|said|ha(?:s|ve) (?:learned|learnt|been told|reported|claimed|revealed|named|said|shared)|exclusive(?:ly)?|exclusive:|sources|journalist|reporter|transfer (?:expert|insider|reporter))`;
const tests = new Map();
const testsFor = o => { if (!tests.has(o.src)) tests.set(o.src, [
  new RegExp(`(?:[Aa]ccording to|[Aa]s per|\\b[Pp]er|\\b[Vv]ia|(?:relayed|[Rr]eported) by|reported by|reported in|revealed by|claimed by|confirmed by|report(?:s)? (?:from|by|in|on)|claims? (?:from|by|in|made by)|information from|writing (?:for|in)|update (?:from|by)|exclusive(?:ly)? (?:from|by|in)|story (?:from|by|in)|courtesy of|quoted by|cited by|relayed by|sources? (?:at|from)|told|,?\\s(?:says?|reports?|claims?|understands?|writes?))\\s+(?:the\\s+)?${W}${o.src}`, 'u'),
  new RegExp(`${o.src}(?:\\s?['’]s?)?(?:\\s+\\([^)]*\\))?(?:,)?\\s+${W}${SAYS}\\b|${o.src}\\s?['’]s?\\s+(?:[\\p{L}\\d'’.-]+\\s+){0,9}?(?:claims?|reports?|says?|states?|reveals?|suggests?)\\b`, 'u') ]); return tests.get(o.src); };
// Being on a programme, or having worked somewhere, is not a report by that outlet.
const STUDIO = o => new RegExp(`(?:speaking|spoke|talking|appear(?:ing|ed|ance)?|working|discuss\\w*|live|pundit|panel\\w*|quoted|said|told|interview(?:ed)?)\\s+(?:\\S+\\s+){0,4}?(?:on|to|for|with|via|by|at)?\\s*(?:the\\s+)?(?:\\S+\\s+){0,2}?${o.src}|${o.src}\\s+(?:(?:\\p{L}+\\s+){0,2})?(?:pundit|panel|studio|presenter|co-?commentator|analyst|breakfast|podcast)`, 'iu');
const TV = /^(?:Sky Sports|talkSPORT|BBC Sport)$/;
const all = () => [...outlets, ...foundOutlets().map(n => ({ name: n, src: `(?<![\\p{L}])${esc(n)}(?![\\p{L}])` }))];
const reported = (o, x) => { const [by, says] = testsFor(o); if (!by.test(x) && !says.test(x)) return false; return !(TV.test(o.name) && STUDIO(o).test(x) && !/\b(?:report(?:s|ed)?|understands?|ha(?:s|ve) learned|according to sky)\b/i.test(x)); };
const pick = (text, src) => { const hit = all().map(o => ({ o, i: text.search(new RegExp(o.src, 'u')) })).filter(h => h.i >= 0 && h.o.name !== src.name && reported(h.o, text)).sort((a, b) => a.i - b.i)[0]; return hit?.o.name; };
export function credit(item, src, near = []) {
  if (src.id === 'official') return { origin: src.name };
  // "Leeds want striker - Bild" and "Bild: Leeds want striker"
  const tail = all().find(o => o.name !== src.name && (new RegExp(`(?:[-–—|]\\s*|\\(|\\bper )(?:the )?${o.src}\\)?\\s*$`, 'u').test(item.title) || new RegExp(`^${o.src}\\s*:`, 'u').test(item.title)));
  if (tail) return { origin: tail.name };
  const title = pick(item.title, src); if (title) return { origin: title };
  const body = sentences([item.desc, item.body].join('. ').slice(0, 5000)), about = body.filter(x => near.includes(x));
  // The sentence closest to one about this player wins, as long as it says the outlet reported something.
  const at = about.map(x => body.indexOf(x)), far = i => at.length ? Math.min(...at.map(j => Math.abs(i - j) + (i < j ? 0.5 : 0))) : i;
  for (const [x] of body.map((x, i) => [x, far(i)]).sort((a, b) => a[1] - b[1]).filter(([x, d]) => d < 9 && !/\b(?:previously|last (?:week|month|summer|year|season)|earlier this|back in|on (?:January|February|March|April|May|June|July|August|September|October|November|December) \d)\b/i.test(x))) { const o = pick(x, src); if (o) return { origin: o }; }
  // Someone it does not know yet, such as a freelance reporter: name them, with a low rating, not the site repeating them.
  for (const x of about) { const n = x.match(WHO)?.[1]?.replace(/[’']s$/, ''); if (n && looksLikeOutlet(n) && n !== src.name && !squad.players.some(p => norm(p).includes(norm(n)))) return { origin: n }; }
  // It says "report" but never says whose. That is weaker than its own reporting.
  return { origin: src.name, vague: !!src.relays || /[-–—]\s*reports?\s*$|\breportedly\b/i.test(item.title) || undefined };
}
const WHO = /(?:[Aa]ccording to|[Aa]s per|[Rr]eported by|[Rr]eports? (?:from|by)|[Cc]laims? (?:from|by))\s+(?:the\s+)?(?:\p{Ll}+\s+){0,3}(\p{Lu}[\p{L}\d'’&-]+(?:\s+\p{Lu}[\p{L}\d'’&-]+){1,2})/u;
const MOVE = /\b(?:transfer|sign(?:s|ed|ing)?|loan|bid|offer|move|interest(?:ed)?|talks|want(?:s|ed)?|keen|target(?:s|ed)?|exit|leave|deal|fee|sale|sell|buy|approach|enquir\w+)\b/i;
const PUNDIT = rx()`\b(?:pundit|[Ee]x-(?:${US}|England|${low(US)}|scout|player|striker|defender|midfielder|goalkeeper|premier league)\b|[Ff]ormer (?:${US}|England|player|scout)|fan\b|supporters?\b|(?:Gary )?Neville|Carragher|Sherwood|Jenas|O'Hara|Merson|Shearer|Lineker|Hutton|Whelan|Robinson|Rooney|Keane|Redknapp|Jordan|Cundy|Goldstein|Micky Gray|Michael Gray|Rory Jennings|Saunders)\b`;
const CHAT = /\b(?:speaking|spoke|talking|appearing|said|told|discuss\w*|reflect\w*)\b.{0,50}\b(?:talkSPORT|Sky Sports|TNT|BBC (?:Radio|Sounds|Five)|podcast|YouTube|show|Overlap|Monday Night|programme)\b|\bI (?:think|reckon|feel|believe|would|wouldn['’]t|can see|can't see)\b/;
export const IF_TITLE = rx('i')`\b(?:could|might|would)\b.{0,45}\b(?:tempt|consider|force|convince|persuade|prompt|think about)\b|\bwhat if\b|\bif (?:${US}|he|they)\b|\btongue-in-cheek\b|\bdream\b.{0,20}\b(?:window|xi|signing)`;
const SOLID = /\b(?:report(?:s|ed)? (?:that|on|this)|it is understood|understands? that|have learned|has learned|according to|sources|have made (?:an? )?(?:enquiry|contact|approach|bid|offer)|submitted|held talks|in talks)\b/i;
export function kindOf(item, near = [], origin = null, src = {}) {
  const t = item.title, text = near.filter(x => x !== t).join(' ');
  if (isOpinion(item)) return 'opinion';
  // A daft headline over a real report is still a report.
  if (IF_TITLE.test(t) && !(origin && origin !== src.name)) return 'if';
  if (PUNDIT.test(t) && !/\breport\b/i.test(t)) return 'chat';
  if (origin === src.name && text && CHAT.test(text) && PUNDIT.test(text) && !SOLID.test(text)) return 'chat';
  return 'report';
}
// The words that close a story down. Each needs to be about a move, so "Neville denies favouritism" is not one.
const SHUT = [
  [/\bno (?:interest|intention|desire|plans?) (?:in|of|to|on)\s+(?:\w+\s+){0,3}(?:sell|selling|sanction\w*|let(?:ting)?|part(?:ing)?|offload\w*|sign(?:ing)?|cash(?:ing)?|allow\w*|enter\w*|pursu\w*|mov(?:e|ing))\b/i, 'no-plan'],
  [/\b(?:not|never|n['’]t) (?:currently |actively |even )?(?:looking|planning|willing|prepared|wanting|want|considering|interested in|entertain\w*)\s*(?:to|on|in)?\s*(?:\w+\s+){0,2}(?:sell\w*|let\w*|part\w*|offload\w*|sign\w*|sanction\w*|any offers?|leave|leaving|a sale)\b/i, 'no-plan'],
  [/\b(?:unwilling|reluctant) to (?:sell|part|let (?:him|\w+(?: \w+)?) (?:go|leave)|offload|lose|sanction)\b/i, 'no-plan'],
  [/\bnot for sale\b|\bnot up for sale\b|\buntouchable\b|\bwill not be (?:sold|leaving)\b/i, 'not-for-sale'],
  [/\b(?:den(?:y|ies|ied)|dismiss(?:es|ed)?|rubbish(?:es|ed)?|play(?:s|ed) down|reject(?:s|ed)?|quash(?:es|ed)?|shut(?:s)? down)\b.{0,60}\b(?:reports?|claims?|rumours?|links?|talk|speculation|interest|suggestions?|move|transfer|exit|sale|bid|offer|approach)\b|\bwide of the mark\b|(?:\bnot|n['’]t) (?:one of|among) (?:those|the|our|their) (?:names|targets|options)\b|\bno truth\b/i, 'denied'],
  [/\b(?:agreed|agrees|signed|signs|set|decided|close) (?:to )?(?:an? |his |on )?(?:\w+ ){0,2}(?:extend|extension|renew(?:al)?|new (?:contract|deal)|stay|contract extension)\b/i, 'staying'],
  [rx('i')`\b(?:reach(?:ed)?|sign(?:ed)?|agree[ds]?|strike|struck) (?:an? |the )?(?:agreement|deal|terms)? ?(?:to extend|for (?:the |a |his )?(?:renewal|extension|new contract)|on (?:a |the )?(?:new contract|renewal|extension))|\b(?:soon|now|officially) sign (?:an? )?(?:extension|new (?:deal|contract)|renewal)\b|\bending (?:${US}|${NICK})\b.{0,20}\binterest\b|\bbeaten (?:them|${US}|${NICK}) to it\b`, 'staying'],
  [rx('i')`\b(?:${US}|${NICK}|${BOSS})\b.{0,30}\b(?:missed out on|miss out on|lost the race|beaten to|snubbed by|turned down by)\b`, 'elsewhere'],
  [/\b(?:will|wants? to|expected to|set to|happy to|prefers? to|plans? to) (?:stay|remain)\b(?! (?:in touch|patient|calm|unbeaten))/i, 'staying'],
  [rx('u')`\b(?:set to|will|has|have|agreed to|about to|on the verge of|close to) (?:sign(?:ed|ing)?|join(?:ed|ing)?)(?: for)? (?!${US}|${NICK}|up\b)\p{Lu}`, 'elsewhere'],
  [rx('u')`\b(?:joining|joins|joined|a move to|a switch to) (?!${US}|${NICK})\p{Lu}[\p{L}]+.{0,60}\b(?:instead|medical|agreed|done|complete)`, 'elsewhere']
];
const NEVERMIND = /\b(?:unless|report(?:s|ed)? (?:den|reject)|bid (?:was |has been )?rejected|reject(?:ed|s)? (?:an? )?(?:bid|offer|approach))\b/i;
export function shutDown(item, near, dir) {
  const own = near.filter(x => x !== item.title).slice(0, 14);
  for (const x of [item.title, ...own]) for (const [re, why] of SHUT) {
    if (!re.test(x) || (why === 'denied' && NEVERMIND.test(x))) continue;
    if (why === 'staying' && /\b(?:if|could|unless|until|hop(?:e|es|ing)|want him|may|might)\b/i.test(x)) continue;
    if (why === 'elsewhere' && (dir !== 'in' || /\b(?:if|could|may|might|since|when|after|before|summer|last (?:year|season)|in 20\d\d)\b/i.test(x))) continue;
    return why;
  }
  return null;
}
// "Smith speculates on a Leeds exit": the person talking is a commentator or pundit, not the player. Only asked about people Wikipedia does not know as footballers.
const TALKS = '(?:speculat|react|reckon|slam|predict|debat|discuss|joke|warn|urge|amaze|stun|baffle)\\w*';
const JOB = '(?:commentators?|co commentators?|pundits?|presenters?|broadcasters?|journalists?|reporters?|podcasters?|hosts?)';
export function isSpeaker(item, who, near = []) {
  const s = name(who); if (new RegExp(`\\b${s} (?:\\w+ )?${TALKS}\\b`).test(norm(item.title))) return true;
  return near.some(x => new RegExp(`\\b${JOB} (?:\\w+ )?${s}\\b|\\b${s} (?:is |was )?(?:an? |the )?(?:\\w+ ){0,2}${JOB}\\b`).test(norm(x)));
}
const name = n => norm(n).split(' ').slice(1).join(' ') || norm(n);
const COVER = s => new RegExp(`\\b(?:replace(?:ment)?s?|cover|back-?ups?|deputy|alternatives?|competition|successors?|heir|partners?|understudy|support|without|absence of|like|similar to)\\b(?: \\w+){0,3} (?:\\w+ )?${s}\\b|\\b${s}(?: s)? (?:\\w+ )?(?:problem|replacement|absence|cover|back up|backup|competition|successor|heir|partner|understudy|dilemma|role|void|suspension|ban)\\b`);
const GO = /\bend(?:s|ing)? .{0,40}\bloan\b|\bemergency brake\b|\bbring (?:him|their \w+|\w+) back\b|\b(?:escapes?|leav(?:e|es|ing)|exit|depart\w*|sell(?:ing)?|sale|sold|offload\w*|cash in|suitors?|(?:interest|bids?|offers?|approach|enquir\w+) (?:from|for)|wanted|targeted|(?:keen|interested|interest) (?:on|in)|want(?:s|ed)? (?:to sign|him)|target(?:s|ing)?|eye(?:s|d|ing)?|pursu\w+|admirers?|move (?:to|away)|loan (?:move|deal|exit|out)|on loan|recall\w*|join|buy(?:ing)?|(?:release|exit|buy ?-?back) clause|poach\w*|talk to (?:\w+ )?clubs|speak to (?:\w+ )?clubs|option to (?:buy|sign)|transfer value|swoop|(?:set|poised|likely|expected) to go)\b/i;
const NOT_US = rx('i')`\binstead of (?:an? )?${US}\b`;
export const aboutCover = (item, who) => COVER(name(who)).test(norm(item.title)) || NOT_US.test(item.title);
export function leaving(item, near, who) {
  if (aboutCover(item, who)) return false;
  // "Everton plot move for striker Will Lankshear", "told to stay amid Arsenal links", "tempted to rejoin Spurs": the words have to be about him.
  const s = name(who), him = new RegExp(`\\b(?:move|approach) for (?:(?!as |while |after |with |but |and |to |amid |if )\\w+ ){0,5}?${s}\\b|\\b${s}\\b.{0,60}\\brejoin|\\b${s}\\b.{0,80}\\bamid (?:\\w+ ){0,6}links\\b`);
  return [item.title, ...near.slice(0, 8)].some(x => GO.test(x) || him.test(norm(x)));
}
export const deadLabel = { 'no-plan': 'The story says there is no plan for it to happen', 'not-for-sale': 'The story says he is not for sale', denied: 'The story says this has been denied or played down', staying: 'The story says he is staying where he is', elsewhere: 'The story says he is going to another club' };
// A short, fixed note for readers when a headline and its story do not match.
export function noteFor({ kind, why, names, teaser }) {
  const who = teaser && names.length ? `This is about ${names.slice(0, 2).join(' and ')}` : '';
  const say = why ? deadLabel[why] : kind === 'if' ? 'A “what if”, not a report of a move' : kind === 'chat' ? 'A pundit or fan talking, not a report' : '';
  return [who, say].filter(Boolean).join('. ') || null;
}
