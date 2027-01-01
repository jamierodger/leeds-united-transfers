// The club's names are kept in one file, with a short copy in the page. These tests keep the two the same, and keep the shared code free of any club.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import leeds from '../clubs/leeds.js'; import { events } from '../worker/alerts.js'; import { checkName } from '../worker/names.js';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), html = read('public/index.html'), US = new Function('return ' + /const US=(\{.*?\});<\/script>/.exec(html)[1])();
test('the page and the collector agree on the club', () => {
  for (const k of ['id', 'folder', 'name', 'short', 'ground']) assert.equal(US[k], leeds[k], k); assert.equal(US.league, leeds.league.name); assert.equal(US.listings, leeds.tv);
  const team = JSON.parse(read('public/team.json')), feeds = JSON.parse(read('config/sources.json')).feeds; assert.equal(team.club, leeds.name); assert.equal(team.short, leeds.short); assert.equal(team.teams, leeds.league.clubs); assert.equal(feeds.find(f => f.id === 'official').name, leeds.official);
});
test('nobody loses what they have saved: Leeds keeps its names in the browser and its boxes in Cloudflare', () => {
  assert.equal(US.saved, 'leeds-'); assert.equal(leeds.store, 'all'); assert.equal(leeds.folder, '');
  for (const k of ['settings', 'seen', 'alerts', 'votes', 'xi', 'guess', 'games']) assert.ok(html.includes(`US.saved+'${k}'`), k);
});
test('the collector does not mention a club outside its comments', () => {
  const allowed = /leeds-united-transfers|LeedsTransferTracker|audience=leeds-tracker|leedsOnly|\|\| 'leeds'|'Leeds United': 'Leeds'/g;
  for (const f of readdirSync(new URL('../src', import.meta.url))) read('src/' + f).split('\n').forEach((l, i) => { const code = l.replace(/(?:^|\s)\/\/.*$/, '').replace(allowed, ''); assert.ok(!/leeds|farke|elland|\blufc\b/i.test(code), `${f}:${i + 1} ${code.slice(0, 120)}`); });
});
test('a club is chosen by name, and alerts and nicknames work for any club', () => {
  const run = club => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { US, rx, isUs, whole, club } from './src/club.mjs'; console.log(JSON.stringify([US, isUs('${club} United'), rx('i')\`\\bjoins? \${US}\\b\`.test('Smith joins Leeds'), club.id, whole(['A', 'B C'])]));`], { cwd: new URL('..', import.meta.url), env: { ...process.env, CLUB: 'leeds' } }));
  assert.deepEqual(run('Leeds'), ['Leeds', true, true, 'leeds', '\\bA\\b|\\bB C\\b']);
  assert.throws(() => execFileSync(process.execPath, ['-e', "import('./src/club.mjs')"], { cwd: new URL('..', import.meta.url), env: { ...process.env, CLUB: '../x' }, stdio: 'pipe' }));
  const boro = { ...leeds, id: 'boro', short: 'Middlesbrough', reserved: ['boro'] }, now = Date.parse('2026-12-29T19:00:00Z'), next = { id: 'x', opponent: 'Leeds', home: true, date: '2026-12-29T19:30:00Z' };
  const e = events({ players: [], season: { deals: [] }, matchday: { next, boro: { players: [{ name: 'A Player', status: 'out' }] } } }, now, boro); assert.equal(e[0].title, 'Middlesbrough v Leeds'); assert.equal(e[1].body, 'A Player: out');
  assert.ok(checkName('Boro', [], boro).error); assert.ok(checkName('Leeds', [], leeds).error);
});
