import test from 'node:test';
import assert from 'node:assert/strict';
import { isRoundup, moveProof, mayStay } from '../src/extract.mjs';
import { wrongArrival, briefInput, parseBrief } from '../src/brief.mjs';
import { build } from '../src/score.mjs';
import { counts } from '../src/window.mjs';
import { events } from '../worker/alerts.js';
import { run } from '../src/collect.mjs';
const squad = [{ name: 'Melvin Bard', loanFrom: 'Nice' }, { name: 'Jayden Bogle' }, { name: 'Joe Rodon' }, { name: 'Joël Piroe', out: true, club: 'West Ham United' }];
const LIST = 'Everything Daniel Farke said after Leeds United defeat - January transfers, Conor Gallagher and Melvin Bard';
test('a roundup headline is spotted, and a single-topic one is not', () => {
  for (const t of [LIST, 'Every word Daniel Farke said on Leeds United form, Europe cries and Daniel James confidence', 'Leeds United press conference: Farke on Bard and Bijol']) assert.ok(isRoundup({ title: t }), t);
  for (const t of ['What Leeds United sources have said as enormous bid update drops on Jaka Bijol', 'Leeds United agree deal to sign Conor Gallagher', 'What Farke said about Bijol bid', "'Emergency brake' can be pulled so player escapes Leeds United in January"]) assert.ok(!isRoundup({ title: t }), t);
});
test('a name in a roundup only counts if a sentence about him talks of a move', () => {
  const it = { title: LIST };
  assert.ok(!moveProof(it, [LIST, 'Bard was booked for a late challenge just before half-time.']));
  assert.ok(moveProof(it, [LIST, 'On Bard, Farke said Leeds want to make the move permanent.']));
});
test('a loan player may be staying, unless the story sends him back', () => {
  assert.ok(mayStay({ title: 'Leeds keen to sign Melvin Bard permanently' }, ['Leeds keen to sign Melvin Bard permanently']));
  assert.ok(mayStay({ title: 'Leeds make Bard decision' }, ['Leeds will take up the option to buy Bard.']));
  assert.ok(!mayStay({ title: 'Nice could recall Melvin Bard' }, ['Bard joined with an option to buy.'])); assert.ok(!mayStay({ title: 'Bard wanted by Lyon' }, ['Lyon want Bard.']));
});
test('the summary never says someone already at Leeds is joining', () => {
  for (const t of ['Melvin Bard has been linked with a move to Leeds United.', 'Reports suggest Bard could join Leeds.', 'Leeds are interested in Melvin Bard.', 'Leeds United want to sign Joe Rodon in January.', 'Daniel Farke has discussed Melvin Bard, who may move to Leeds.']) assert.ok(wrongArrival(t, squad), t);
  for (const t of ['Leeds want to make Melvin Bard’s loan from Nice permanent.', 'Conor Gallagher has been linked with a move to Leeds United.', 'Leeds are interested in Conor Gallagher.', 'Joe Rodon could leave Leeds for Lyon.', 'Camilo Durán may join Leeds, where Jayden Bogle has impressed.', 'Jayden Bogle has impressed since he joined Leeds.', 'Joe Rodon is close to a new contract at Leeds.']) assert.ok(!wrongArrival(t, squad), t);
  const s = [{ id: 1, title: 'Bard and Leeds', url: 'https://a.co/1', source: 'A' }, { id: 2, title: 'Leeds stadium plans approved', url: 'https://a.co/2', source: 'A' }, { id: 3, title: 'New Leeds board member named', url: 'https://a.co/3', source: 'A' }];
  const b = parseBrief(JSON.stringify({ overall: 'Bard could join Leeds.', points: [{ topic: 'Transfers', text: 'Bard has been linked with a move to Leeds.', ids: [1] }, { topic: 'Club', text: 'Stadium plans have been approved.', ids: [2] }, { topic: 'Club', text: 'A new board member has been named.', ids: [3] }] }), s, [], squad);
  assert.equal(b.points.length, 2); assert.equal(b.overall, null); assert.match(b.dropped[0], /already at Leeds/);
});
test('the AI is told who is already at Leeds', () => {
  const now = Date.parse('2026-12-27T17:00Z'), s = briefInput({ news: [{ title: LIST, url: 'https://a.co/1', source: 'A', origin: 'A', date: '2026-12-27T07:00:00Z', category: 'Transfer talk' }], players: [], squad }, now);
  assert.match(s[0].about, /Melvin Bard is ALREADY a Leeds player, on loan from Nice/);
});
test('a permanent move shows as staying, is not marked right or wrong, and has its own alert wording', () => {
  const p = { id: 'melvin-bard', dir: 'stay', club: 'Nice', stage: 'Talks', denied: false }, r = { title: 'Leeds open talks to sign Bard permanently', url: 'https://a.co/9', source: 'BBC Sport', origin: 'BBC Sport', date: '2026-12-27T07:00:00.000Z', players: [p] };
  const v = build({ reports: [r], players: { 'melvin-bard': { name: 'Melvin Bard', club: 'Leeds United' } }, moves: [], book: {} }, Date.parse('2026-12-27T17:00Z')).players[0];
  assert.equal(v.dir, 'stay'); assert.equal(v.loanFrom, 'Nice'); assert.ok(!counts(r, p));
  const e = events({ players: [{ ...v, cred: { score: 80, why: [] } }] }, Date.now())[0]; assert.equal(e.title, 'Melvin Bard: permanent move reported'); assert.match(e.body, /^On loan from Nice/);
});
