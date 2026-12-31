import test from 'node:test';
import assert from 'node:assert/strict';
import { leaving, farewell, OLD, NEW, MOVED } from '../worker/moved.js';
const at = (u, method = 'GET') => leaving(new Request(u, { method }));
test('only the old address’s front page forwards', async () => {
  assert.equal(at(`https://${OLD}/`), MOVED);
  assert.equal(at(NEW + '/'), false);
  for (const p of ['/sw.js', '/data.json', '/ai/brief', '/alerts/key', '/votes/1']) assert.equal(at(`https://${OLD}${p}`), false, p);
  assert.equal(at(`https://${OLD}/`, 'POST'), false);
  const t = await farewell().text(); assert.ok(t.includes(NEW)); assert.ok(!t.includes('leeds-owner'));
});
