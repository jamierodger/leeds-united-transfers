import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vote } from '../worker/votes.js';
import preview, { preview as env2 } from '../worker/preview.js';
const file = n => readFileSync(new URL('../public/' + n, import.meta.url), 'utf8'), team = JSON.parse(file('team.json')), history = JSON.parse(file('history.json')), page = file('index.html');
const me = '10000000-1000-4000-8000-100000000000', cast = [], box = { fetch: async (u, o) => { if (o) cast.push(JSON.parse(o.body)); return Response.json({ finish: {} }); } };
const env = { ASSETS: { fetch: async r => { const p = new URL(r.url || r).pathname; return p === '/team.json' ? Response.json(team) : p === '/data.json' ? Response.json({ squad: [], old: true }) : new Response('page'); } }, VOTES: { idFromName: n => n, get: () => box } };
const ask = (id, body, now = Date.parse('2027-01-10'), head = {}) => vote(new Request('https://x.test/votes/' + id, body ? { method: 'POST', headers: head, body: JSON.stringify(body) } : {}), env, now);
test('a final position prediction is taken once a season and checked', async () => {
  const id = 'finish-' + team.season;
  assert.equal((await ask(id)).status, 200);
  assert.equal((await ask(id, { kind: 'finish', value: '4', voter: me })).status, 200); assert.equal(cast.at(-1).value, '4');
  for (const value of ['0', '21', '4.5', 'x', '']) assert.equal((await ask(id, { kind: 'finish', value, voter: me })).status, 400, value);
  assert.equal((await ask(id, { kind: 'finish', value: '4', voter: 'me' })).status, 400);
  assert.equal((await ask(id, { kind: 'motm', value: '4', voter: me })).status, 400);
  assert.equal((await ask('finish-1999-00')).status, 404);
  assert.equal((await ask(id, { kind: 'finish', value: '4', voter: me }, Date.parse(team.finishCloses) + 1)).status, 409);
  assert.equal((await ask(id, { kind: 'finish', value: '4', voter: me }, undefined, { origin: 'https://other.test' })).status, 403);
});
test('the test version switches off alerts, feedback and the owner page, and stays out of search', async () => {
  for (const p of ['alerts/device', 'feedback/send', 'owner/login', 'ai/brief']) assert.equal((await preview.fetch(new Request('https://x.test/' + p, { method: 'POST' }), env)).status, 503, p);
  const r = await preview.fetch(new Request('https://x.test/'), env); assert.equal(await r.text(), 'page'); assert.equal(r.headers.get('x-robots-tag'), 'noindex');
});
test('the test version uses the live news, and its own copy if that fails', async () => {
  assert.equal((await (await env2(env, async () => Response.json({ live: 1 })).ASSETS.fetch('https://a.b/data.json')).json()).live, 1);
  assert.equal((await (await env2(env, async () => { throw new Error('down'); }).ASSETS.fetch('https://a.b/data.json')).json()).old, true);
});
test('team facts and past results are complete', () => {
  assert.equal(team.ground.stands.length, 4); for (const s of team.ground.stands) for (const k of ['id', 'name', 'who', 'food', 'access']) assert.ok(s[k], s.id + ' ' + k);
  const names = Object.values(team.clubs.regions).flat().flatMap(c => c[1]); for (const n of Object.keys(team.clubs.links)) assert.ok(names.includes(n), n);
  assert.ok(history.games.length > 1400); for (const g of history.games) assert.ok(/^\d{4}-\d\d-\d\d$/.test(g[0]) && g[1] && [0, 1].includes(g[2]) && g[3] >= 0 && g[4] >= 0 && [0, 1, 2].includes(g[5]), g.join());
  assert.ok(!/[\w.]+@[\w.]+\.\w+/.test(JSON.stringify(team)), 'no email addresses');
});
test('every address has a screen, and old links still work', () => {
  const views = page.match(/const VIEWS=\{(.*?)\},sec=/)[1], ids = [...views.matchAll(/(\w+):\['\w*','(\w+)'/g)];
  assert.ok(ids.length > 20); for (const [, , s] of ids) assert.ok(page.includes(`id="v-${s}"`), s);
  for (const old of ['news', 'match', 'table', 'in', 'out', 'squad', 'deals', 'window', 'record', 'sources', 'settings', 'owner']) assert.ok(ids.some(x => x[1] === old), old);
});
