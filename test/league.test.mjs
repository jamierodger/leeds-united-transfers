import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite'; import { readFileSync } from 'node:fs';
import { League, league, points, tidyCode, names, newCodeFor, removeName } from '../worker/league.js'; import { checkName, rude, keyOf } from '../worker/names.js'; import { Votes, vote } from '../worker/votes.js';
const rot = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)), id = n => `1000000${n}-1000-4000-8000-100000000000`;
const setup = () => {
  const make = C => { const db = new DatabaseSync(':memory:'), o = new C({ storage: { sql: { exec: (q, ...a) => { const s = db.prepare(q); return /^SELECT/.test(q) ? s.all(...a) : (s.run(...a), []); } } } }); return { idFromName: x => x, get: () => ({ fetch: (u, r) => o.fetch(new Request(u, r)) }) }; };
  const boxes = {}, data = { squad: [{ name: 'Joe Rodon', out: false }, { name: 'Dominic Calvert-Lewin', out: false }], matchday: { last: null, next: { id: '2026-12-29-hull-city', opponent: 'Hull City', date: '2026-12-29T19:30:00.000Z' } }, league: { results: [] } };
  const team = { season: '2026-27', finishCloses: '2027-04-30T22:59:00Z', teams: 20, leaguePractice: true };
  const env = { LEAGUE: make(League), VOTES: { idFromName: x => x, get: x => (boxes[x] ??= make(Votes)).get() }, ASSETS: { fetch: async u => Response.json(/team/.test(u) ? team : data) } };
  const before = Date.parse('2026-12-28T12:00Z'), req = (p, b, h = {}) => new Request('https://t.co/' + p, b ? { method: 'POST', headers: { origin: 'https://t.co', ...h }, body: JSON.stringify(b) } : {});
  const go = async (p, b, now = before, h) => { const r = await league(req('league/' + p, b, h), env, now), j = await r.json(); return { status: r.status, ...j }; };
  return { env, data, team, go, before, pick: (n, value, kind = 'score', match = '2026-12-29-hull-city', now = before) => vote(req('votes/' + match, { kind, value, voter: id(n) }), env, now) };
};
test('league: 3 for the exact score, 1 for the right result, and a corrected result is worked out again', async () => {
  assert.deepEqual([points('2-1', 2, 1), points('1-0', 2, 1), points('1-1', 2, 1), points('0-0', 1, 1), points('0-2', 2, 0)], [3, 1, 0, 1, 0]);
  const { go, pick, data } = setup(); await pick(1, '2-1'); await pick(2, '1-0'); await pick(3, '0-0'); await pick(4, '3-0');
  const a = await go('name', { voter: id(1), name: 'Exact Emma' }); assert.equal(a.name, 'Exact Emma'); assert.match(a.code, /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/); await go('name', { voter: id(2), name: 'Right Raj' }); await go('name', { voter: id(3), name: 'Wrong Will' });
  data.league.results = [{ date: '2026-12-29T19:30:00.000Z', us: 2, them: 1 }]; let t = await go('table');
  assert.deepEqual(t.rows, [{ r: 1, name: 'Exact Emma', p: 3, x: 1, o: 1, g: 1 }, { r: 2, name: 'Right Raj', p: 1, x: 0, o: 1, g: 1 }, { r: 3, name: 'Wrong Will', p: 0, x: 0, o: 0, g: 1 }]); assert.equal(t.players, 3); assert.equal(t.practice, true);
  assert.equal((await go('name', { voter: id(4), name: 'Late Leo' })).name, 'Late Leo'); assert.equal((await go('me', { voter: id(4) })).p, 1); // predictions from before the nickname count
  data.league.results[0].us = 0; data.league.results[0].them = 0; t = await go('table'); assert.equal(t.rows[0].name, 'Wrong Will'); assert.equal((await go('me', { voter: id(3) })).r, 1); assert.equal((await go('me', { voter: id(1) })).r, 2);
});
test('league: a new season starts everyone from nothing and keeps the nicknames', async () => {
  const { go, pick, data, team } = setup(); await pick(1, '2-1'); await go('name', { voter: id(1), name: 'Emma' }); data.league.results = [{ date: '2026-12-29T19:30:00.000Z', us: 2, them: 1 }]; assert.equal((await go('table')).rows[0].p, 3);
  team.season = '2027-28'; assert.deepEqual((await go('table')).rows, [{ r: 1, name: 'Emma', p: 0, x: 0, o: 0, g: 0 }]);
});
test('league: scores stay hidden until kick-off, other picks show straight away', async () => {
  const { go, pick, data } = setup(), M = '2026-12-29-hull-city'; await pick(1, '2-1'); await pick(2, '1-1'); await go('name', { voter: id(1), name: 'Emma' });
  let r = await go('picks/' + M); assert.equal(r.early, true); assert.equal(r.score, undefined); assert.ok(!JSON.stringify(r).includes('2-1'));
  r = await go('picks/' + M, null, Date.parse('2026-12-29T19:31Z')); assert.deepEqual(r.score, [['Emma', '2-1']]); // no name, not listed
  assert.equal((await pick(1, 'Joe Rodon', 'motm', M, Date.parse('2026-12-29T21:20Z'))).status, 200); assert.deepEqual((await go('picks/' + M, null, Date.parse('2026-12-29T21:21Z'))).motm, [['Emma', 'Joe Rodon']]);
  await pick(1, '6', 'finish', 'finish-2026-27'); assert.deepEqual((await go('picks/finish-2026-27')).finish, [['Emma', '6']]); data.matchday.next = null; assert.equal((await go('picks/2026-12-29-hull-city')).early, true); assert.equal((await go('picks/../x')).status, 404);
});
test('nickname: kept until changed, one each, moved with a code, and forgotten on request', async () => {
  const { go, pick, env } = setup(); await pick(1, '2-1'); const a = await go('name', { voter: id(1), name: '  Marching  On ' }); assert.equal(a.name, 'Marching On');
  assert.equal((await go('name', { voter: id(2), name: 'marching-ON' })).status, 409); const b = await go('name', { voter: id(1), name: 'Marcher' }); assert.equal(b.name, 'Marcher'); assert.equal(b.code, undefined); assert.equal((await go('name', { voter: id(2), name: 'Marching On' })).status, 200);
  const r = await go('restore', { code: a.code.toLowerCase().replace(/-/g, ' ') }); assert.equal(r.voter, id(1)); assert.deepEqual((await go('me', { voter: r.voter })).picks.score, { '2026-12-29-hull-city': '2-1' });
  assert.equal((await go('restore', { code: 'AAAA-AAAA-AAAA' })).status, 404); assert.equal((await go('restore', { code: 'AAAA' })).status, 400); assert.equal(tidyCode('oil1'), '0111');
  const c = await go('code', { voter: id(1) }); assert.equal((await go('restore', { code: a.code })).status, 404); assert.equal((await go('restore', { code: c.code })).voter, id(1)); assert.equal((await go('code', { voter: 'x' })).status, 400);
  assert.ok(!JSON.stringify([await go('table'), await names(env)]).includes(id(1))); // the device number is private
  await go('forget', { voter: id(1) }); assert.deepEqual(await go('me', { voter: id(1) }), { status: 200, name: null, removed: false });
  for (const [p, x, h] of [['name', { voter: 'x', name: 'Bob' }], ['me', {}], ['name', [1]]]) assert.equal((await go(p, x, undefined, h)).status, 400);
  assert.equal((await go('name', { voter: id(3), name: 'Bobby' }, undefined, { origin: 'https://evil.com' })).status, 403);
  let last; for (let i = 0; i < 21; i++) last = await go('name', { voter: `${20000000 + i}-1000-4000-8000-100000000000`, name: 'Many ' + i }, undefined, { 'cf-connecting-ip': '1.2.3.4' }); assert.equal(last.status, 429);
});
test('nickname: the owner can remove one, it cannot be used again, and three removals end it', async () => {
  const { go, env } = setup(); for (const [i, n] of ['Rotter', 'Rotter Two', 'Rotter Three'].entries()) { assert.equal((await go('name', { voter: id(1), name: n })).name, n); const l = await names(env); assert.equal((await removeName(env, l.names[0].n)).status, 200); assert.equal((await go('me', { voter: id(1) })).removed, true); assert.equal((await go('name', { voter: id(2), name: n })).status, 400); }
  assert.equal((await go('name', { voter: id(1), name: 'Nice Now' })).status, 403); assert.equal((await removeName(env, 1)).status, 404);
});
test('nickname: rude, copied and odd names are turned away, ordinary ones are not', () => {
  const squad = ['Joe Rodon', 'Dominic Calvert-Lewin'], no = n => assert.ok(checkName(n, squad).error, n), yes = n => assert.equal(checkName(n, squad).name, n);
  for (const w of ['shpx', 'Fh', 'phag', 'jnaxre', 'fuvg', 'avttre', 'uvgyre', 'unccl fuvg']) { const x = rot(w.toLowerCase()); if (x.length > 2) { no(x); no(x.toUpperCase()); no(x + '99'); } }
  no(rot('shpx').split('').join(' ')); no(rot('shpx').split('').join('_')); no(rot('fuvg').replace('s', '5').replace('i', '1')); no(rot('shpx').replace('u', 'uuuuu'));
  for (const n of ['Joe Rodon', 'rodon', 'Calvert-Lewin', 'Leeds United', 'Official Leeds', 'Admin', 'Our End', 'ab', 'x'.repeat(19), '<b>hi</b>', 'me@you.com', 'leeds.com', '07700900123', '😀😀😀', 'Аdam', '1919', '', null, {}]) no(n);
  for (const n of ['Dave', 'MOT 1919', 'Scunthorpe White', 'Zoë', 'Łukasz', "O'Leary's Babes", 'Whites_1972', 'Peacock', 'Dickens', 'Cassie', 'Nigel', 'Big Tone 88', 'Rodon Fan', 'Arsenal Hater', 'Yorkshire Pud', 'Badminton Ben']) yes(n);
  assert.equal(keyOf('Zoë-B'), 'zoeb'); assert.ok(!rude('Leeds till I die')); assert.ok(!/fuck|cunt(?!horpe)/i.test(readFileSync(new URL('../worker/names.js', import.meta.url), 'utf8')));
});
test('votes: still work when the league does not', async () => { const { env, pick } = setup(); env.LEAGUE = { idFromName: x => x, get: () => ({ fetch: async () => { throw new Error('down'); } }) }; const r = await pick(1, '2-1'); assert.equal(r.status, 200); assert.deepEqual((await r.json()).score, { '2-1': 1 }); });

test('devices: one code keeps settings, nickname and picks in step, with or without a nickname', async () => {
  const { go, pick } = setup(), set = { size: 'large', theme: 'retro', cards: 'compact', tab: 'match', min: 45, mute: ['Sky Sports'], skip: [], rivals: ['mu'], spoil: true, insta: false, video: true };
  assert.deepEqual(await go('sync', { voter: id(1), rev: 0, settings: set }), { status: 200, off: true }); // nothing is kept until someone asks for a code
  const c = await go('code', { voter: id(1) }); assert.match(c.code, /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  let r = await go('sync', { voter: id(1), rev: 0, settings: { ...set, email: 'a@b.c', theme: 'pink', tab: '<b>', mute: 'all' } }); assert.equal(r.rev, 1); assert.equal(r.settings, null);
  const b = await go('restore', { code: c.code }); assert.deepEqual([b.voter, b.name], [id(1), null]);
  r = await go('sync', { voter: b.voter, rev: 0 }); assert.deepEqual(r.settings, { size: 'large', cards: 'compact', min: 45, skip: [], rivals: ['mu'], spoil: true, insta: false, video: true }); // odd values are dropped
  assert.equal((await go('sync', { voter: id(1), rev: 1 })).settings, null); // already up to date
  await go('sync', { voter: id(1), rev: 1, settings: set }); r = await go('sync', { voter: id(1), rev: 1 }); assert.deepEqual([r.rev, r.settings], [2, set]);
  await pick(1, '2-1'); const n = await go('name', { voter: id(1), name: 'Emma' }); assert.equal(n.code, undefined); // the code she already has stays the same
  assert.equal((await go('restore', { code: c.code })).name, 'Emma'); r = await go('sync', { voter: id(1), rev: 2 }); assert.equal(r.name, 'Emma'); assert.deepEqual(r.picks.score, { '2026-12-29-hull-city': '2-1' });
  await go('forget', { voter: id(1) }); assert.equal((await go('restore', { code: c.code })).name, null); await go('unsync', { voter: id(1) }); assert.equal((await go('restore', { code: c.code })).status, 404); assert.equal((await go('sync', { voter: id(1), rev: 2 })).off, true);
  let last; for (let i = 0; i < 21; i++) last = await go('code', { voter: `${30000000 + i}-1000-4000-8000-100000000000` }, undefined, { 'cf-connecting-ip': '1.2.3.4' }); assert.equal(last.status, 429);
});
test('devices: people who already had a nickname and code get this without doing anything', async () => {
  const { go, env } = setup(), a = await go('name', { voter: id(1), name: 'Emma' }); await go('unsync', { voter: id(1) }); // as it was before
  let r = await go('sync', { voter: id(1), rev: 0, settings: { theme: 'dark' } }); assert.equal(r.rev, 1); assert.equal((await go('restore', { code: a.code })).voter, id(1)); assert.deepEqual((await go('sync', { voter: id(1), rev: 0 })).settings, { theme: 'dark' });
  assert.equal((await go('sync', { voter: id(1), rev: 1, settings: { mute: Array(61).fill('x') } })).rev, 2); assert.equal((await go('sync', { voter: id(1), settings: { x: 'y'.repeat(7000) } })).status, 400);
});

test('nickname: the owner can give a new code, which keeps the points and ends the old code', async () => {
  const { go, env, pick, data } = setup(); await pick(1, '2-1'); const a = await go('name', { voter: id(1), name: 'Lost Lee' }); await go('sync', { voter: id(1), rev: 0, settings: { min: 45 } }); data.league.results = [{ date: '2026-12-29T19:30:00.000Z', us: 2, them: 1 }]; await go('table');
  const n = (await names(env)).names[0].n, r = await newCodeFor(env, n), j = await r.json(); assert.equal(r.status, 200); assert.equal(j.name, 'Lost Lee'); assert.match(j.code, /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/); assert.ok(!JSON.stringify(j).includes(id(1)));
  assert.equal((await go('restore', { code: a.code })).status, 404); const b = await go('restore', { code: j.code }); assert.deepEqual([b.voter, b.name], [id(1), 'Lost Lee']); assert.equal((await go('me', { voter: b.voter })).p, 3); assert.equal((await go('sync', { voter: id(1), rev: 0 })).settings.min, 45);
  assert.equal((await newCodeFor(env, 99)).status, 404); assert.equal((await go('recode', { voter: id(1), n })).status, 404); // not reachable from outside the owner page
});
