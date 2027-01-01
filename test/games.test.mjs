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
const G = J('games.json'), H = J('history.json').games, { hlPairs } = new Function(part('higher') + 'return {hlPairs}')(), S = new Function(part('season') + 'return {sOf,sRes,sOpts,sClues}')();
test('line-ups: eleven different starters each, one keeper, and a source', () => {
  assert.equal(new Set(G.lineups.map(l => l.k)).size, G.lineups.length);
  for (const l of G.lineups) { assert.equal(new Set(l.xi.map(x => x[1])).size, 11, l.k); assert.equal(l.xi.filter(x => x[0] === 'GK').length, 1, l.k); assert.match(l.s, /^\d{4}\/\d\d$/); assert.match(l.w, /^https:\/\/en\.wikipedia/);
    const [d, m, y] = l.d.split(' '); assert.equal(S.sOf(new Date(`${d} ${m} ${y} 12:00Z`).toISOString().slice(0, 10)), l.s, l.k); }
});
test('higher or lower: always a clear answer, closer as the run grows, and keepers stay out of goals', () => {
  for (const k of ['games', 'goals']) for (const run of [0, 5, 20]) { const p = hlPairs(G.players, k, run), i = k === 'goals' ? 4 : 3; assert.ok(p.length > 100, k + run); for (const [a, b] of p) { assert.ok(a[i] !== b[i]); if (k === 'goals') assert.ok(a[2] !== 'GK' && b[2] !== 'GK'); } }
});
test('guess the season: seasons are split in the right place and every question has enough to go on', () => {
  assert.equal(S.sOf('2020-07-22'), '2019/20'); assert.equal(S.sOf('2020-09-12'), '2020/21'); assert.equal(S.sOf('1999-08-07'), '1999/00'); assert.equal(S.sOf('2022-07-30'), '2022/23');
  const m = S.sRes(H), all = Object.keys(m).filter(s => m[s].length >= 38).sort(); assert.ok(all.length > 30); for (const s of all) { assert.ok(m[s].length <= 46, s); assert.ok(S.sOpts(all, s).length >= 3); assert.equal(S.sClues(m[s]).length, 7); }
});
// Boro has the same games, with its own facts.
const BC = J('boro/careers.json'), BG = J('boro/games.json'), BH = J('boro/history.json').games;
test('Boro games: career paths, line-ups, pairs and seasons are all complete', () => {
  assert.equal(new Set(BC.players.map(p => p.n)).size, BC.players.length); assert.ok(!BC.others.some(o => BC.players.some(p => p.n === o)));
  for (const p of BC.players) { assert.ok(p.t.some(t => t[1] === 'Middlesbrough' && t[2] > 0), p.n); assert.ok(p.d >= 1 && p.d <= 4 && p.pos && p.nat, p.n); } for (let d = 1; d < 5; d++) assert.ok(BC.players.filter(p => p.d === d).length > 5);
  const words = html.match(/const LP=\{([^}]*)\}/)[1]; assert.equal(new Set(BG.lineups.map(l => l.k)).size, BG.lineups.length);
  for (const l of BG.lineups) { assert.equal(new Set(l.xi.map(x => x[1])).size, 11, l.k); assert.equal(l.xi.filter(x => x[0] === 'GK').length, 1, l.k); for (const [p] of l.xi) assert.ok(new RegExp(`\\b${p}:`).test(words), p); assert.match(l.w, /^https:\/\/(?:en\.wikipedia\.org|www\.(?:irishtimes|sportsmole\.co|tntsports\.co)\.?(?:uk|com))\//); assert.equal(S.sOf(new Date(l.d + ' 12:00Z').toISOString().slice(0, 10)), l.s, l.k); }
  for (const k of ['games', 'goals']) for (const run of [0, 5, 20]) assert.ok(hlPairs(BG.players, k, run).length > 100, k + run); assert.equal(new Set(BG.players.map(p => p[0])).size, BG.players.length);
  const m = S.sRes(BH), all = Object.keys(m).filter(s => m[s].length >= 38).sort(); assert.ok(all.length > 20); for (const s of all) { assert.ok(m[s].length <= 46, s); assert.ok(S.sOpts(all, s).length >= 3, s); assert.equal(S.sClues(m[s]).length, 7); }
});
test('club facts: both clubs have every part the page shows, and every fan club link belongs to a group', () => {
  for (const f of ['team.json', 'boro/team.json']) { const t = J(f), names = Object.values(t.clubs.regions).flat().flatMap(x => x[1]); assert.ok(t.instagram && /^UU[\w-]{22}$/.test(t.youtube.list) && t.youtube.url, f);
    assert.deepEqual(t.ground.stands.map(s => s.id).sort(), ['east', 'north', 'south', 'west']); for (const s of t.ground.stands) assert.ok(s.name && s.aka && s.who && s.access, s.id); assert.ok(t.travel.links.length > 1 && t.travel.ways.length && t.travel.roads && t.famous.people.length);
    assert.equal(new Set(names).size, names.length); for (const k of [...Object.keys(t.clubs.links), ...Object.keys(t.clubs.about || {})]) assert.ok(names.includes(k), k); for (const u of [...Object.values(t.clubs.links), ...t.travel.links.map(x => x[1]), ...t.ground.sources.map(x => x[1])]) assert.match(u, /^https:\/\//); }
});
test('both teams have as many games to play', () => {
  const C = J('careers.json'), G = J('games.json'); assert.ok(BC.players.length >= C.players.length); assert.ok(BG.lineups.length >= G.lineups.length);
  for (const p of BC.players) assert.ok(p.t.some(x => x[1] === 'Middlesbrough' && x[2]), p.n);
});
test('chants: both clubs have the same number, each with a story and a way to hear it', () => {
  const [a, b] = ['team.json', 'boro/team.json'].map(f => J(f).chants); assert.equal(a.list.length, b.list.length); assert.equal(a.list[0].name, 'Marching on Together'); assert.equal(b.list[0].name, 'Pigbag');
  for (const c of [a, b]) { assert.equal(new Set(c.list.map(x => x.name)).size, c.list.length); for (const x of c.list) assert.ok(x.about.length > 40 && x.find, x.name); for (const [n, u] of c.sources) { assert.ok(n); assert.match(u, /^https:\/\//); } }
});
test('podcasts: both clubs have the same number, each with a description and its own Apple Podcasts page', () => {
  const [a, b] = ['team.json', 'boro/team.json'].map(f => J(f).podcasts); assert.equal(a.list.length, b.list.length); const all = [...a.list, ...b.list]; assert.equal(new Set(all.map(x => x.url)).size, all.length);
  for (const x of all) { assert.ok(x.name && x.by && x.about.length > 40, x.name); assert.match(x.url, /^https:\/\/podcasts\.apple\.com\/gb\/podcast\/[\w-]+\/id\d+$/); }
});
