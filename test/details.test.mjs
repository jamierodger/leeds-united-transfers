import test from 'node:test'; import assert from 'node:assert/strict';
import { parseTv, parseOfficials, clubOfficials, sameRef, addDetails } from '../src/details.mjs';
import { totals, pounds, windowView, recordView } from '../src/window.mjs';
import { learnResults } from '../src/learn.mjs';
import { vote, openFor } from '../worker/votes.js';
test('TV: channels for the first team only', () => {
  const row = (t, c) => `<div class="fixture"><div class="fixture__time">12:30</div><div class="fixture__teams">${t}  </div><div class="fixture__channel">${c.map(x => `<span class="channel-pill" style="a: b;">${x}</span>`).join('')}</div></div>`;
  const l = parseTv(`<div class="fixture-date">Saturday 26th December 2026</div>${row('Aston Villa v Leeds United', ['TNT Sports 1', 'HBO Max'])}<div class="fixture-date">Friday 1st January 2027</div>${row('Leeds United U21 v Spurs', ['X'])}${row('Leeds United v Everton', ['Sky Sports+'])}`);
  assert.deepEqual(l, [{ day: '2026-12-26', channels: ['TNT Sports 1', 'HBO Max'] }, { day: '2027-01-01', channels: ['Sky Sports+'] }]);
});
test('referee: read from the league list, or the club’s article', () => {
  const b = (id, r, v) => `<div data-match-reference="${id}" data-title=""></div><p><strong>Referee</strong>: ${r}. <strong>Assistants</strong>: Nick Greenhalgh, Craig Taylor. <strong>Fourth official</strong>: Craig Pawson. <strong>VAR</strong>: ${v}. <strong>Assistant VAR:</strong> Ian Hussin.</p>`;
  assert.deepEqual(parseOfficials(b(1, 'Rob Jones', 'Paul Tierney') + b(2, 'Stuart Attwell (pictured)', 'James Bell')), { 1: { referee: 'Rob Jones', var: 'Paul Tierney' }, 2: { referee: 'Stuart Attwell', var: 'James Bell' } });
  assert.deepEqual(clubOfficials('The officials for Saturday’s meeting have been announced, with Robert Jones set to take charge at Villa Park. Fourth official: Anthony Backhouse Video Assistant Referee: Paul Tierney Additional Video Assistant Referee: Ian Hussin'), { referee: 'Robert Jones', var: 'Paul Tierney' });
  assert.equal(clubOfficials('Leeds won at the weekend.'), null); assert.ok(sameRef('Rob Jones', 'R Jones')); assert.ok(!sameRef('Rob Jones', 'M Jones'));
});
test('details: joined to the right match, with the last match kept for voting', () => {
  const now = Date.parse('2026-12-26T20:00:00Z'), V = { opponent: 'Aston Villa', home: false, date: '2026-12-26T12:30:00.000Z', comp: 'Premier League' }, H = { opponent: 'Hull City', home: false, date: '2026-12-29T19:30:00.000Z', comp: 'Premier League' };
  const md = addDetails({ tv: { at: now, list: [{ day: '2026-12-29', channels: ['Sky Sports+'] }] }, officials: { id: '2026-12-26-aston-villa', referee: 'Rob Jones' }, matchday: { last: V } }, { next: H, fixtures: [H] }, { results: [{ opponent: 'Fulham', date: '2026-12-19T15:00:00.000Z', home: true, us: 3, them: 0 }] }, now);
  assert.deepEqual(md.next.tv, ['Sky Sports+']); assert.equal(md.officials, undefined); assert.equal(md.last.id, '2026-12-26-aston-villa'); assert.equal(md.last.us, null);
});
test('window: fees add up, and only deals inside it count', () => {
  assert.equal(pounds('£45,000,000'), 45e6); assert.equal(pounds('£8.5m'), 85e5); assert.equal(pounds('Free'), null);
  assert.deepEqual(totals([{ type: 'in', fee: '£10,000,000' }, { type: 'in', fee: 'Undisclosed' }, { type: 'out', fee: '£2m' }]), { spent: { n: 2, sum: 1e7, hidden: 1 }, got: { n: 1, sum: 2e6, hidden: 0 } });
  const w = windowView([{ name: 'A', type: 'in', date: '2027-01-10T12:00:00Z', fee: '£1m' }, { name: 'B', type: 'loan-out', date: '2026-12-11T12:00:00Z' }], [{ name: 'C', until: '8 January 2027' }, { name: 'D', until: '30 June 2027' }], Date.parse('2027-01-12'));
  assert.equal(w.name, 'January 2027'); assert.deepEqual(w.deals.map(d => d.name), ['A']); assert.deepEqual(w.ending.map(l => l.name), ['C']);
});
test('track record: settled by a deal, or when the window shuts; contract talk is not a claim', () => {
  const r = (origin, id, o = {}, x = {}) => ({ title: 'Link', url: 'https://a.co/' + origin + id, origin, source: origin, date: '2027-01-20T12:00:00Z', players: [{ id, dir: 'in', club: 'X', stage: 'Interest', ...o }], ...x });
  const s = { players: { a: { name: 'Al Ace' }, b: { name: 'Bo Bee' }, c: { name: 'Cy Cee' } }, moves: [{ type: 'joined', name: 'Al Ace', club: 'X', date: '2027-01-25T12:00:00Z' }], reports: [r('Bild', 'a'), r('Bild', 'b'), r('Marca', 'b', {}, { title: 'Leeds plan summer move' }), r('Marca', 'c', { stage: 'Contract talks' }), r('Marca', 'c', { denied: true })] };
  learnResults(s, Date.parse('2027-01-26')); assert.deepEqual(s.verdicts.map(v => [v.player, v.right]), [['Al Ace', true]]);
  learnResults(s, Date.parse('2027-02-06')); assert.equal(s.track.Bild.n, 1); // someone still links Bo Bee with a summer move, so he stays open
  s.reports.splice(2, 1); learnResults(s, Date.parse('2027-02-06')); assert.deepEqual([s.track.Bild.n, s.track.Bild.right, s.verdicts[0].right], [2, 1, false]);
  assert.deepEqual(recordView(s).outlets.map(o => o.name), ['Bild']); learnResults({ players: {}, reports: [] }, 0);
});
test('votes: only the right match, at the right time, for a real player', async () => {
  const data = { squad: [{ name: 'Joël Piroe' }, { name: 'Away Man', out: true }], matchday: { last: { id: '2026-12-26-aston-villa', date: '2026-12-26T12:30:00Z' }, next: { id: '2026-12-29-hull-city', date: '2026-12-29T19:30:00Z' } } }, got = [];
  const env = { ASSETS: { fetch: async () => Response.json(data) }, VOTES: { idFromName: x => x, get: id => ({ fetch: async (u, o) => { got.push([id, o && JSON.parse(o.body)]); return Response.json({}); } }) } };
  const go = (id, b, t, h = {}) => vote(new Request('https://t.co/votes/' + id, { method: 'POST', body: JSON.stringify({ voter: '11111111-1111-4111-8111-111111111111', ...b }), headers: h }), env, Date.parse(t)).then(r => r.status);
  const S = { kind: 'score', value: '2-1' }, M = { kind: 'motm', value: 'Joël Piroe' };
  assert.equal(await go('2026-12-29-hull-city', S, '2026-12-29T19:29:00Z'), 200); assert.equal(await go('2026-12-29-hull-city', S, '2026-12-29T19:31:00Z'), 409);
  assert.equal(await go('2026-12-26-aston-villa', M, '2026-12-26T13:00:00Z'), 409); assert.equal(await go('2026-12-26-aston-villa', M, '2026-12-26T14:20:00Z'), 200); assert.equal(await go('2026-12-26-aston-villa', M, '2026-12-29T19:31:00Z'), 409);
  assert.equal(await go('2026-12-26-aston-villa', { kind: 'motm', value: 'Away Man' }, '2026-12-26T14:20:00Z'), 400); assert.equal(await go('2026-12-30-arsenal', S, '2026-12-26T14:20:00Z'), 404); assert.equal(await go('2026-12-29-hull-city', S, '2026-12-27T00:00:00Z', { origin: 'https://evil.co' }), 403);
  assert.equal(got.length, 2); assert.equal(openFor(data, 'x', 0), null);
});
