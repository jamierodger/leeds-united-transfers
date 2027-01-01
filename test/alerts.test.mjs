import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite';
import { createECDH, createDecipheriv, hkdfSync, randomBytes, createPublicKey, verify } from 'node:crypto';
import boro from '../clubs/boro.js';
import { Alerts, alerts, bundle, events, pushHost, quiet } from '../worker/alerts.js';
const noon = Date.parse('2026-12-26T12:00:00Z');
const data = (o = {}) => ({ players: [], season: { deals: [] }, matchday: { next: { id: '2026-12-29-hull-city', opponent: 'Hull City', home: true, date: '2026-12-29T19:30:00Z', tv: ['Sky Sports+'] }, leeds: { players: [] } }, ...o });
const link = (id, score, o = {}) => ({ id, name: id, dir: 'in', stage: 'Interest', clubs: ['Celtic'], cred: { score, why: [] }, ...o });
const make = () => { const db = new DatabaseSync(':memory:'), set = []; return { set, box: new Alerts({ storage: { setAlarm: async t => set.push(t), sql: { exec: (q, ...a) => { const s = db.prepare(q); return /^SELECT/.test(q) ? s.all(...a) : (s.run(...a), []); } } } }, {}) }; };
const phone = n => { const e = createECDH('prime256v1'); e.generateKeys(); const auth = randomBytes(16); return { e, auth, endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') } }; };
const join = (box, p, types) => box.fetch(new Request('https://alerts.local/device', { method: 'POST', body: JSON.stringify({ ...p.sub, types, ip: '1.1.1.1' }) }));
// Opens a message the way a phone does.
const open = (p, body) => {
  body = Buffer.from(body); const salt = body.subarray(0, 16), pub = body.subarray(21, 86), ct = body.subarray(86, -16), h = (k, s, i, n) => Buffer.from(hkdfSync('sha256', k, s, i, n));
  const ikm = h(p.e.computeSecret(pub), p.auth, Buffer.concat([Buffer.from('WebPush: info\0'), p.e.getPublicKey(), pub]), 32), d = createDecipheriv('aes-128-gcm', h(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), h(ikm, salt, 'Content-Encoding: nonce\0', 12));
  d.setAuthTag(body.subarray(-16)); const t = Buffer.concat([d.update(ct), d.final()]); assert.equal(t.at(-1), 2); return JSON.parse(t.subarray(0, -1));
};
test('alerts: what counts', () => {
  const k = (o, t = noon) => events(data(o), t).map(e => e.key);
  assert.deepEqual(k({ players: [link('a', 65), link('b', 64), link('c', 90, { done: {} }), link('d', 80, { stage: 'Contract talks' }), link('e', 80, { cred: { score: 80, why: ['Someone involved has denied or played it down'] } })] }), ['link-in-a']);
  assert.deepEqual(k({ season: { deals: [{ name: 'Joël Piroe', type: 'out', club: 'X', date: '2026-12-25T12:00:00Z' }, { name: 'Old', type: 'in', date: '2026-12-01T12:00:00Z' }, { name: 'Back', type: 'returned', date: '2026-12-25T12:00:00Z' }] } }), ['deal-out-joel-piroe']);
  assert.deepEqual(k({}, Date.parse('2026-12-29T18:20:00Z')), []); const e = events(data(), Date.parse('2026-12-29T18:30:00Z'))[0]; assert.equal(e.title, 'Leeds v Hull City'); assert.equal(e.body, 'Kick-off at 19:30 on Sky Sports+');
  assert.equal(bundle([1, 2, 3, 4, 5].map(n => ({ type: 'links', name: 'P' + n }))).map(m => m.title + '|' + m.body)[0], '5 strong transfer links|P1, P2, P3, P4 and 1 more');
  assert.equal(quiet(Date.parse('2026-12-26T21:59:00Z')), false); assert.equal(quiet(Date.parse('2026-12-26T22:00:00Z')), true); assert.equal(quiet(Date.parse('2026-07-01T07:00:00Z')), false);
});
test('alerts: only real push services, own site and known types', async () => {
  for (const u of ['https://fcm.googleapis.com/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/x', 'https://wns2-ln2p.notify.windows.com/x']) assert.ok(pushHost(u), u);
  for (const u of ['http://fcm.googleapis.com/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/', 'https://notpush.apple.com/', 'https://fcm.googleapis.com:8080/', 'https://a@fcm.googleapis.com/', undefined]) assert.ok(!pushHost(u), u);
  const env = { ALERTS: { idFromName: x => x, get: () => ({ fetch: async () => new Response('{}') }) } }, p = phone(1), go = (b, h = {}, path = 'device') => alerts(new Request('https://t.co/alerts/' + path, { method: 'POST', body: JSON.stringify(b), headers: h }), env).then(r => r.status);
  assert.equal(await go({ ...p.sub, types: ['deals'] }), 200); assert.equal(await go({ ...p.sub, types: ['spam'] }), 400); assert.equal(await go({ ...p.sub, p256dh: 'AAAA', types: ['deals'] }), 400);
  assert.equal(await go({ ...p.sub, types: ['deals'] }, { origin: 'https://evil.com' }), 403); assert.equal(await go({}, {}, 'check'), 404);
});
test('alerts: sent once, to the right devices, and readable only by them', async () => {
  const { box, set } = make(), a = phone('a'), b = phone('b'); await join(box, a, ['links']); await join(box, b, ['deals']); assert.equal(set.length, 2);
  let got = []; const post = async (u, o) => { got.push([u, o]); return new Response(null, { status: 201 }); };
  await box.send(post, Date.now()); assert.equal(got.length, 2); assert.equal(open(a, got.find(g => g[0] === a.endpoint)[1].body).title, 'Alerts are on');
  const [, t, k] = got[0][1].headers.authorization.match(/^vapid t=(.+), k=(.+)$/), [h, c, s] = t.split('.'), raw = Buffer.from(k, 'base64url');
  assert.ok(verify('sha256', h + '.' + c, { key: createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://fcm.googleapis.com');
  got = []; assert.deepEqual(await box.check(data({ players: [link('old', 70)] }), noon), { alerts: 0, queued: 0 }); // already in the app when alerts began
  const two = data({ players: [link('old', 70), link('new', 80)] }), night = Date.parse('2026-12-26T23:00:00Z'), morning = Date.parse('2026-12-27T08:00:00Z');
  assert.equal((await box.check(two, night)).queued, 0); assert.equal((await box.check(two, morning)).queued, 1); assert.equal((await box.check(two, morning)).queued, 0);
  await box.send(post, morning); assert.equal(got.length, 1); assert.deepEqual(open(a, got[0][1].body), { title: 'new: strong link to Leeds', body: 'From Celtic. Credibility 80 out of 100', url: '#player-new', team: 'leeds' }); assert.throws(() => open(b, got[0][1].body));
});
test('alerts: retries a busy service, forgets a device that has gone', async () => {
  const { box } = make(), a = phone('a'); await join(box, a, ['links']); let n = 0; const now = Date.now(), count = t => box.one('SELECT COUNT(*) AS n FROM ' + t).n;
  await box.send(async () => { n++; return new Response('', { status: 503 }); }, now); assert.equal(count('queue'), 1);
  await box.send(async () => { n++; return new Response('', { status: 410 }); }, now); assert.equal(n, 2); assert.equal(count('devices'), 0); assert.equal(count('queue'), 0);
  await join(box, a, ['links']); await join(box, a, []); assert.equal(count('devices'), 0); assert.equal(count('queue'), 0);
});
const joinB = (box, p, types) => box.fetch(new Request('https://alerts.local/device', { method: 'POST', body: JSON.stringify({ ...p.sub, types, club: 'boro', ip: '1.1.1.1' }) }));
test('alerts: each club has its own fans, and one phone can follow both', async () => {
  const { box } = make(), l = phone('leeds'), b = phone('boro'), two = phone('two'), count = t => box.one('SELECT COUNT(*) AS n FROM ' + t).n;
  await join(box, l, ['links']); await joinB(box, b, ['links']); await join(box, two, ['links']); await joinB(box, two, ['links']); assert.equal(count('devices'), 2); assert.equal(count('fans'), 2);
  const got = [], post = async (u, o) => { got.push([u, o]); return new Response(null, { status: 201 }); }, D = (...p) => data({ players: p, matchday: { next: null, boro: { players: [] }, leeds: { players: [] } } }); await box.send(post, Date.now());
  assert.deepEqual(got.filter(g => g[0] === two.endpoint).map(g => open(two, g[1].body).title).sort(), ['Alerts are on', 'Boro alerts are on']); got.length = 0;
  // Each club starts quietly, whichever is checked first, and the same player can be news for both.
  assert.equal((await box.check(D(link('old', 70)), noon)).alerts, 0); assert.equal((await box.check(D(link('old', 70)), noon, boro)).alerts, 0);
  assert.equal((await box.check(D(link('old', 70), link('new', 80)), noon, boro)).queued, 2); assert.equal((await box.check(D(link('old', 70), link('new', 80)), noon, boro)).queued, 0); await box.send(post, noon);
  assert.deepEqual(got.map(g => g[0]).sort(), [b.endpoint, two.endpoint].sort()); assert.deepEqual(open(b, got.find(g => g[0] === b.endpoint)[1].body), { title: 'new: strong link to Boro', body: 'From Celtic. Credibility 80 out of 100', url: '#player-new', team: 'boro' }); got.length = 0;
  assert.equal((await box.check(D(link('old', 70), link('new', 80)), noon)).queued, 2);
  assert.equal((await box.check(D(link('old', 70), link('new', 80), link('c', 80), link('d', 80)), noon, boro)).queued, 2); await box.send(post, noon); assert.ok(got.some(g => g[0] === b.endpoint && open(b, g[1].body).title === 'Boro: 2 strong transfer links'));
  // Turning one team off leaves the other on.
  await joinB(box, two, []); assert.equal(count('devices'), 2); assert.equal(count('fans'), 1); await join(box, two, []); assert.equal(count('devices'), 1);
  const env = { ALERTS: { idFromName: x => x, get: id => ({ fetch: async (u, o) => Response.json({ id, club: JSON.parse(o.body).club }) }) } }, go = club => alerts(new Request('https://t.co/alerts/device', { method: 'POST', body: JSON.stringify({ ...b.sub, types: ['deals'] }) }), env, club).then(r => r.json());
  assert.deepEqual(await go(undefined), { id: 'all', club: 'leeds' }); assert.deepEqual(await go(boro), { id: 'all', club: 'boro' });
});
test('alerts: one club\u2019s news failing does not stop the other, and the phone count covers both', async () => {
  const { box } = make(), b = phone('b'); await joinB(box, b, ['links']); await join(box, b, ['links']); let down = 'boro/data.json';
  box.env = { ASSETS: { fetch: async u => { if (String(u).endsWith(down)) throw new Error('gone'); return Response.json(data()); } } };
  assert.equal((await box.fetch(new Request('https://alerts.local/check', { method: 'POST' }))).status, 200); down = 'data.json'; await assert.rejects(box.fetch(new Request('https://alerts.local/check', { method: 'POST' })));
  assert.equal((await (await box.owner('who', { hash: 'x' })).json()).phones, 1);
});
