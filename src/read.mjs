// Reads one story and decides: what is it about, which players, which way, who said it, and does the headline match?
import { sentences, inSquad, bookEntry, subjects, clubFor, stage, doneDir, isTransferStory, wantedByUs, isRoundup, moveProof, mayStay, isContract, isOpinion, isTease, norm, slug, namesIn } from './extract.mjs';
import { credit, kindOf, shutDown, leaving, aboutCover, isSpeaker, noteFor } from './claims.mjs';
import { topicFor } from './topics.mjs';
import { BOSS, isUs, rx } from './club.mjs';
import { loansOut } from './season.mjs';
const BOSSY = rx('i')`${BOSS}`, ROLE = /\b(?:striker|winger|midfielder|defender|goalkeeper|forward|attacker|full-back|centre-back|left-back|right-back|playmaker)\b/i;
// wiki(name) finds a footballer: { id }, null when there is none, undefined when it could not check.
export async function readStory(it, s, { state, wiki, rivals = [], hint = null }) {
  if (s.topic) return { category: s.topic, unsure: false, origin: s.name, kind: 'report', opinion: false, players: [] }; // a site about one thing, such as kits
  const players = [], about = [], reasons = []; let later = false;
  const official = s.id === 'official', topic = topicFor({ ...it, source: s.name }), women = topic.topic === 'Women and academy' && topic.sure;
  const list = women || !(isTransferStory(it) || official) ? [] : subjects(it, Object.values(state.players).map(p => p.name));
  const lines = sentences([it.desc, it.body.slice(0, 5000)].join('. ')), last = n => norm(n).split(' ').slice(1).join(' ') || norm(n), says = (x, n) => ` ${norm(x)} `.includes(` ${last(n)} `);
  if (hint && !list.some(c => norm(c.name).includes(norm(hint)))) list.unshift({ name: hint, score: 9, near: lines.filter(x => says(x, hint)) });
  for (const c of list) {
    // Writers say "he" or "the 23-year-old" next, so the lines after his name count too, until someone else is named.
    const wide = []; let run = 0; for (const x of lines) { const him = says(x, c.name), other = !him && namesIn(x).some(n => norm(n) !== norm(c.name) && !BOSSY.test(n)); run = him ? 3 : other ? 0 : run - 1; if (him || run > 0) wide.push(x); }
    const w = await wiki(c.name);
    // Not a footballer Wikipedia knows: keep only squad players, or strong matches described by position.
    if (w === undefined && !inSquad(c.name)) { later = true; continue; }
    if (!w && !inSquad(c.name) && !(c.score >= 9 && c.name.includes(' ') && ROLE.test(c.near.join(' ')))) continue;
    if (!w && !inSquad(c.name) && isSpeaker(it, c.name, c.near)) continue;
    const id = w?.id || slug(c.name), info = state.players[id] ??= { name: c.name };
    const entry = bookEntry(info.name) || bookEntry(c.name), done = doneDir(it, c.name);
    // Youngsters out on loan are not in the squad list, and Wikipedia shows them at the other club. The season page knows they are ours.
    const lent = loansOut(state, +new Date(it.date || Date.now())).find(d => [info.name, c.name].some(n => norm(n) === norm(d.name)));
    const own = entry ? entry.status !== 'left' : isUs(info.club) || isUs(info.parent) || !!lent;
    if (official && !done) continue; // the club's own site reports finished deals, not links
    if (!own && !done && !wantedByUs([it.title, ...c.near])) continue;
    if (!done && isRoundup(it) && !moveProof(it, c.near)) continue;
    if (inSquad(info.name)) info.known = true;
    const dirIn = !own && done !== 'out', stay = own && !done && !!entry?.loanFrom && entry.status === 'here' && mayStay(it, c.near);
    const st = stage(it, c.near, s, done);
    // One of ours: a story about cover for him or about his new contract is not a story about him leaving.
    if (own && !done && !stay) {
      if (aboutCover(it, info.name)) { reasons.push('cover'); continue; }
      if (st === 'Contract talks' && !GOES.test([it.title, ...c.near.slice(0, 6)].join(' '))) { about.push(id); continue; }
      if (!leaving(it, c.near, info.name)) { about.push(id); continue; }
    }
    const from = credit(it, s, c.near), kind = done ? 'report' : kindOf(it, [...new Set([...c.near, ...wide])], from.origin, s), why = done ? null : shutDown(it, [...new Set([...c.near, ...wide])], dirIn ? 'in' : stay ? 'stay' : 'out');
    const mention = clubFor(it, [...new Set([...c.near, ...wide])], { rivals, own, name: info.name }), club = own && lent?.club === mention && /\brecall/i.test(it.title) ? null : own || done === 'out' ? mention : (info.club && !isUs(info.club) ? info.club : mention);
    if (!players.some(p => p.id === id)) players.push({ id, dir: done || (stay ? 'stay' : own ? 'out' : 'in'), club: stay ? entry.loanFrom : club, stage: why && !['Bid', 'Talks'].includes(st) ? 'Interest' : st, denied: !!why, ...(why && { why }), kind, from, ...(done && { done, loan: /\bloan\b/i.test(it.title) }) });
  }
  // If two players share a story, the club a signing comes from is not where ours is going.
  for (const p of players) if (p.dir === 'out' && players.some(q => q.dir === 'in' && q.club === p.club)) p.club = null;
  const lead = players[0], from = lead?.from ?? credit(it, s), kind = lead?.kind ?? kindOf(it, [], from.origin, s), T = norm(it.title);
  const names = players.map(p => state.players[p.id].name), hidden = names.length > 0 && !names.some(n => T.includes(norm(n).split(' ').slice(1).join(' ') || norm(n)));
  const teaser = hidden && isTease(it.title), note = noteFor({ kind: players.length ? kind : null, why: lead?.why, names, teaser });
  // Misleading: it sells a move, and the story underneath says something else.
  const misleading = players.length > 0 && kind !== 'opinion' && (!!lead.why && !DENIES.test(it.title) || kind === 'if' || (kind === 'chat' && !CHATTY.test(it.title)));
  for (const p of players) { delete p.from; delete p.kind; }
  return { later, category: players.length || (about.length && isContract(it)) ? 'Transfer talk' : topic.topic, unsure: !players.length && !topic.sure, origin: from.origin, ...(from.vague && { vague: true }), kind, opinion: kind === 'opinion', ...(misleading && { misleading: true }), ...(note && { note }), ...(about.length && { about }), players };
}
const GOES = /\b(?:leave|leaving|exit|sell|sale|sold|(?:interest|offers?|bids?) from|speak to|talk to|free (?:to|transfer)|pre-?contract|wanted by|end of his (?:contract|deal))\b/i;
const DENIES = /\b(?:no|not|den(?:y|ies|ied)|reject\w*|rubbish\w*|dismiss\w*|stay\w*|instead|miss(?:ed)? out|backfired|blow|snub\w*|ruled? out|learn outcome|only)\b|n['’]t\b/i, CHATTY = /\b(?:pundit|shares?|says?|said|claims?|warn\w*|reacts?|admission|tells?|urges?|believes?|thinks?|predict\w*|asks?|told to stay)\b|: ['‘"“]/i;
