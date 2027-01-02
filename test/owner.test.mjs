import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite'; import { createECDH, randomBytes } from 'node:crypto';
import { Alerts } from '../worker/alerts.js'; import { owner, lessons, SORTS } from '../worker/owner.js'; import { TOPICS } from '../src/topics.mjs'; import { feedback } from '../worker/feedback.js';
const setup = () => {
  const run = (db, q, a) => { const s = db.prepare(q); return /^SELECT/.test(q) ? s.all(...a) : (s.run(...a), []); }, a = new DatabaseSync(':memory:'), f = new DatabaseSync(':memory:');
  f.exec('CREATE TABLE feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, message TEXT, read INTEGER NOT NULL DEFAULT 0)');
  const st = q => { const m = (...x) => ({ go: () => run(f, q, x), first: async () => run(f, q, x)[0], all: async () => ({ results: run(f, q, x) }), run: async () => run(f, q, x) }); return { ...m(), bind: m }; };
  const env = { OWNER_KEY: 'four random words here\n', OWNER_LIMIT: { limit: async () => ({ success: true }) }, FEEDBACK_LIMIT: { limit: async () => ({ success: true }) }, FEEDBACK: { prepare: st, batch: async l => l.forEach(x => x.go()) } };
  const box = new Alerts({ storage: { setAlarm: async () => {}, sql: { exec: (q, ...x) => run(a, q, x) } } }, env); env.ALERTS = { idFromName: x => x, get: () => ({ fetch: (u, o) => box.fetch(new Request(u, o)) }) };
  const go = (path, body, cookie, origin = 'https://t.co') => owner(new Request('https://t.co/owner/' + path, { method: body ? 'POST' : 'GET', headers: { ...(cookie && { cookie }), ...(body && { origin }) }, body: body && JSON.stringify(body) }), env);
  return { env, box, go, send: m => feedback(new Request('https://t.co/feedback/send', { method: 'POST', headers: { origin: 'https://t.co' }, body: JSON.stringify({ message: m }) }), env) };
};
const enter = async go => { const r = await go('login', { pass: ' four random words here' }); assert.equal(r.status, 200); const c = r.headers.get('set-cookie'); assert.match(c, /HttpOnly; Secure; SameSite=Strict/); return c.split(';')[0]; };
test('owner: nothing without the passphrase', async () => {
  const { go, env } = setup();
  for (const [p, b] of [['messages'], ['name', { do: 'code', n: 1 }], ['message', { do: 'delete', id: 1 }], ['alert', { on: true }], ['logout', {}]]) for (const c of [undefined, '__Secure-owner=' + 'a'.repeat(64), '__Secure-owner=x']) assert.equal((await go(p, b, c)).status, 401, p);
  for (const pass of ['wrong', '', undefined, 5, ['four random words here']]) { const r = await go('login', { pass }); assert.equal(r.status, 403); assert.equal(r.headers.get('set-cookie'), null); }
  assert.equal((await go('login', { pass: 'four random words here' }, null, 'https://evil.com')).status, 403);
  for (let i = 5; i < 30; i++) await go('login', { pass: 'x' }); assert.equal((await go('login', { pass: 'four random words here' })).status, 429);
  delete env.OWNER_KEY; assert.equal((await go('login', { pass: 'undefined' })).status, 503); env.OWNER_KEY = ' '; assert.equal((await go('login', { pass: '' })).status, 503);
});
test('owner: reads, marks, deletes, signs out, and a new passphrase ends old sign-ins', async () => {
  const { go, env, send } = setup(), c = await enter(go); await send('First one'); await send('Second one');
  let d = await (await go('messages', null, c)).json(); assert.equal(d.unread, 2); assert.equal(d.messages[0].message, 'Second one');
  await go('message', { do: 'read', id: 1 }, c); assert.equal((await go('message', { do: 'drop', id: 1 }, c)).status, 400); await go('message', { do: 'delete', id: 2 }, c); d = await (await go('messages', null, c)).json(); assert.equal(d.unread, 0); assert.equal(d.messages.length, 1);
  const key = env.OWNER_KEY; env.OWNER_KEY = 'new words'; assert.equal((await go('messages', null, c)).status, 401); env.OWNER_KEY = key; assert.equal((await go('messages', null, c)).status, 200);
  await go('logout', {}, c); assert.equal((await go('messages', null, c)).status, 401);
});
test('owner: alerted about feedback, grouped, never at night, and only the owner', async () => {
  const { go, box, env } = setup(), c = await enter(go), e = createECDH('prime256v1'); e.generateKeys(); const sub = n => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, p256dh: e.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') });
  await box.fetch(new Request('https://alerts.local/device', { method: 'POST', body: JSON.stringify({ ...sub('fan'), types: ['deals'] }) })); box.sql.exec('DELETE FROM queue');
  assert.equal((await go('alert', { on: true, ...sub('me') }, c)).status, 200); const q = () => box.sql.exec('SELECT endpoint, message FROM queue').map(x => [x.endpoint.split('/').pop(), JSON.parse(x.message).title]);
  const say = (n, m) => { box.meta('waiting', n); box.meta('latest', m); }, noon = Date.parse('2026-12-26T12:00:00Z'), T = 6e4;
  say(1, 'Hi'); await box.tellOwner(noon); assert.deepEqual(q(), [['me', 'New feedback']]); say(2, 'Hi'); await box.tellOwner(noon + 4 * T); assert.equal(q().length, 1); await box.tellOwner(noon + 6 * T); assert.equal(q()[1][1], '2 new feedback messages');
  say(1, 'Late'); await box.tellOwner(noon + 11 * 60 * T); assert.equal(q().length, 2); await box.tellOwner(noon + 20 * 60 * T); assert.equal(q().length, 3);
  const sent = []; await box.send(async u => { sent.push(u); return new Response(null, { status: 201 }); }, noon + 20 * 60 * T); assert.ok(sent.length && sent.every(u => u.endsWith('/me')));
  env.OWNER_KEY = 'changed'; say(1, 'Hi'); await box.tellOwner(noon + 21 * 60 * T); assert.equal(q().length, 0); env.OWNER_KEY = 'four random words here\n'; await go('logout', {}, c); assert.equal(box.one('SELECT COUNT(*) AS n FROM owners').n, 0);
});
test('owner: puts a story in the right topic, and the collector can read the fix', async () => {
  const { go, env } = setup(), fix = { url: 'https://m.co/a', title: 'A headline', topic: 'Players' }; assert.deepEqual(await lessons(env), []); assert.deepEqual([...SORTS].sort(), [...TOPICS].sort());
  assert.equal((await go('sort', fix)).status, 401); const c = await enter(go);
  for (const bad of [{ ...fix, topic: 'Nonsense' }, { ...fix, url: 'javascript:alert(1)' }, { ...fix, title: '' }, { url: fix.url, title: 'x', flag: 'drop' }]) assert.equal((await go('sort', bad, c)).status, 400);
  const saved = (await (await go('sort', fix, c)).json()).fixed['https://m.co/a']; assert.deepEqual([saved.topic, saved.flag], ['Players', null]); assert.ok(Date.now() - new Date(saved.at) < 6e4); // the page needs the time, to know when a news check has read it
  await go('sort', { url: fix.url, title: fix.title, flag: 'misleading' }, c); const l = await lessons(env); assert.deepEqual([l.length, l[0].topic, l[0].flag, Object.keys(l[0]).join()], [1, 'Players', 'misleading', 'url,title,topic,flag,at']);
});
test('owner: nicknames for both clubs, and removing one never touches the other club', async () => {
  const { go, env } = setup(), c = await enter(go), boxes = {}, { League } = await import('../worker/league.js');
  env.LEAGUE = { idFromName: x => x, get: x => ({ fetch: (u, r) => (boxes[x] ??= (() => { const db = new DatabaseSync(':memory:'); return new League({ storage: { sql: { exec: (q, ...a) => { const s = db.prepare(q); return /^SELECT/.test(q) ? s.all(...a) : (s.run(...a), []); } } } }); })()).fetch(new Request(u, r)) }) };
  const join = (x, n, name) => env.LEAGUE.get(x).fetch('https://league.local/name', { method: 'POST', body: JSON.stringify({ id: 'p' + n, name, key: name.toLowerCase(), code: 'c' + n, ip: 'none', at: 1, season: '2026-27', results: [], from: '', to: '' }) });
  await join('all', 1, 'Emma'); await join('all', 2, 'Raj'); await join('boro', 1, 'Emma'); await join('boro', 3, 'Rita');
  const list = async () => { const d = await (await go('messages', null, c)).json(); return [d.league.names.map(x => x.name).sort(), d.leagues.boro.names.map(x => x.name).sort()]; };
  assert.deepEqual(await list(), [['Emma', 'Raj'], ['Emma', 'Rita']]);
  assert.equal((await go('name', { do: 'remove', n: 1, club: 'boro' }, c)).status, 200); assert.deepEqual(await list(), [['Emma', 'Raj'], ['Rita']]);
  assert.equal((await go('name', { do: 'remove', n: 2 }, c)).status, 200); assert.deepEqual(await list(), [['Emma'], ['Rita']]); // an older page sends no club, and means Leeds
  for (const club of ['arsenal', 'constructor', null, 5]) assert.equal((await go('name', { do: 'remove', n: 1, club }, c)).status, 400); assert.deepEqual(await list(), [['Emma'], ['Rita']]);
});
