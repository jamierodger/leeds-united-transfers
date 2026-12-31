// The break-even sums, the career path game, and the hand-typed facts behind both.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const html = readFileSync('public/index.html', 'utf8'), J = f => JSON.parse(readFileSync('public/' + f)), part = k => html.match(new RegExp(`/\\*${k}\\*/([\\s\\S]*?)/\\*end\\*/`))[1];
const { bookOf, leftOf } = new Function(part('money') + 'return {bookOf,leftOf}')(), { gPick, gRows, gPast } = new Function(part('guess') + 'return {gPick,gRows,gPast}')();
const at = d => Date.parse(d), near = (a, b, by = .06) => assert.ok(Math.abs(a - b) < by, `${a} is not about ${b}`);
test('break-even fee: spread evenly, re-spread by a new deal, capped at five years', () => {
  near(bookOf(20, [['2024-07-01', 2028]], at('2026-07-01')), 10); // 20m over four years, two years in
  near(bookOf(20, [['2024-07-01', 2028], ['2026-07-01', 2030]], at('2028-07-01')), 5); // the 10m left is spread over four more
  near(bookOf(70, [['2026-07-01', 2033]], at('2027-07-01')), 56); // a seven-year deal still counts over five
  assert.equal(bookOf(0, [['2025-07-01', 2028]], at('2026-01-01')), 0); assert.equal(bookOf(null, [['2025-07-01', 2028]], 0), null);
  assert.equal(bookOf(10, [['2023-08-25', 2027]], at('2027-08-01')), 0); assert.equal(leftOf(2027, at('2026-12-31')), 6); assert.equal(leftOf(2029, at('2026-12-31')), 30);
});
test('contracts: every entry is complete and in order', () => {
  const c = J('contracts.json').players; assert.equal(new Set(c.map(p => p.n)).size, c.length);
  for (const p of c) { assert.match(p.url, /^https:\/\//, p.n); if (p.loan) { assert.ok(p.loan.from && at(p.loan.until), p.n); continue; }
    assert.ok(p.deals.length && 'fee' in p, p.n); p.deals.forEach(([d, y], i) => { assert.ok(at(d) && y >= +d.slice(0, 4) && y - d.slice(0, 4) <= 6, p.n); if (i) assert.ok(d > p.deals[i - 1][0], p.n); }); if (p.fee) assert.match(p.feeUrl, /^https:\/\//, p.n); }
});
test('guess the player: one a day, no repeats until all are used, and teams appear in three steps', () => {
  const c = J('careers.json'), n = c.players.length, day = i => new Date(at(c.start) + i * 864e5).toISOString().slice(0, 10);
  assert.equal(new Set(Array.from({ length: n }, (_, i) => gPick(day(i), c.start, n))).size, n); assert.equal(gPick(day(n), c.start, n), 0); assert.ok(gPick('2026-12-01', c.start, n) >= 0);
  assert.deepEqual(gPast(c.start, c.start, n), []); assert.deepEqual(gPast('2027-01-02', '2026-12-31', n), ['2027-01-01', '2026-12-31']); assert.equal(gPast('2027-12-31', c.start, n).length, n - 1);
  assert.deepEqual([0, 1, 2, 3, 5].map(g => gRows(9, g)), [3, 6, 9, 9, 9]); assert.equal(gRows(1, 0), 1);
  for (const p of c.players) { assert.ok(p.t.some(t => t[1] === 'Leeds United' && t[2] > 0), p.n); assert.ok(p.d >= 1 && p.d <= 4 && p.pos && p.nat, p.n); }
  for (let d = 1; d < 5; d++) assert.ok(c.players.filter(p => p.d === d).length > 5); assert.ok(!c.others.some(o => c.players.some(p => p.n === o)));
});
