import test from 'node:test'; import assert from 'node:assert/strict'; import { feedback } from '../worker/feedback.js';
test('feedback: keeps real messages only, and nothing about the sender', async () => {
  let kept = [], n = 0, ok = true; const env = { FEEDBACK_LIMIT: { limit: async () => ({ success: ok }) }, FEEDBACK: { prepare: q => ({ bind: (...a) => ({ q, a, first: async () => ({ n }) }) }), batch: async s => kept.push(s[0].a) } };
  const go = (b, h = { origin: 'https://t.co' }, m = 'POST') => feedback(new Request('https://t.co/feedback/send', { method: m, headers: { 'cf-connecting-ip': '1.2.3.4', ...h }, body: m === 'POST' ? JSON.stringify(b) : undefined }), env, Date.parse('2026-12-26T12:00:00Z')).then(r => r.status);
  assert.equal(await go({ message: ' Great app\nMOT ' }), 200); assert.deepEqual(kept, [['2026-12-26T12:00:00.000Z', 'Great app\nMOT']]);
  assert.equal(await go({ message: ' ' }), 400); assert.equal(await go({ message: 5 }), 400); assert.equal(await go({ message: 'x'.repeat(1001) }), 400); assert.equal(await go({ message: 'junk', website: 'x' }), 200);
  assert.equal(await go({ message: 'hello' }, { origin: 'https://evil.com' }), 403); assert.equal(await go(null, {}, 'GET'), 404);
  ok = false; assert.equal(await go({ message: 'hello' }), 429); ok = true; n = 200; assert.equal(await go({ message: 'hello' }), 429); assert.equal(kept.length, 1);
});
