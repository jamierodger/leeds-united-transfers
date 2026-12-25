import test from 'node:test'; import assert from 'node:assert/strict';
import { tick } from '../worker/index.js';
const now = Date.parse('2026-12-25T20:10:00Z'), env = (updated, key = 'k\n') => ({ GITHUB_KEY: key, ASSETS: { fetch: async () => Response.json({ updated }) } });
test('timer: starts an update when due, skips when recent, and says why it failed', async () => {
  let seen = null; const ok = async (u, o) => { seen = [u, o]; return new Response(null, { status: 204 }); };
  assert.match(await tick(env('2026-12-25T19:00:00Z', ''), ok, now), /No GITHUB_KEY/); assert.equal(seen, null);
  assert.match(await tick(env('2026-12-25T19:40:00Z'), ok, now), /recently/); assert.equal(seen, null);
  assert.equal(await tick(env('2026-12-25T19:11:00Z'), ok, now), 'Update started');
  assert.match(seen[0], /leeds-united-transfers\/actions\/workflows\/update\.yml\/dispatches$/); assert.equal(seen[1].headers.authorization, 'Bearer k'); assert.deepEqual(JSON.parse(seen[1].body), { ref: 'main' });
  await assert.rejects(tick(env('2026-12-25T19:11:00Z'), async () => new Response('', { status: 401 }), now), /wrong or has expired/);
});
