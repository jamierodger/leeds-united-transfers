// The club's names are kept in one file, with a short copy in the page. These tests keep the two the same, and keep the shared code free of any club.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import leeds from '../clubs/leeds.js'; import boro from '../clubs/boro.js'; import { clubFrom, boxName } from '../worker/clubs.js'; import { vote } from '../worker/votes.js'; import { events } from '../worker/alerts.js'; import { checkName } from '../worker/names.js';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), html = read('public/index.html'), PAGE = new Function('return ' + /const CLUBS=(\{[\s\S]*?\n.*?\}\});\n/.exec(html)[1])(), US = PAGE.leeds;
test('the page and the collector agree on the club', () => {
  for (const [p, c] of [[US, leeds], [PAGE.boro, boro]]) for (const k of ['id', 'folder', 'name', 'short', 'ground']) assert.equal(p[k], c[k], k);
  assert.equal(PAGE.boro.league, boro.league.name); assert.equal(PAGE.boro.listings, boro.tv); const bt = JSON.parse(read('public/boro/team.json')); assert.equal(bt.club, boro.name); assert.equal(bt.teams, boro.league.clubs); assert.equal(US.league, leeds.league.name); assert.equal(US.listings, leeds.tv);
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
  const other = { ...leeds, id: 'boro', short: 'Middlesbrough', reserved: ['boro'] }, now = Date.parse('2026-12-29T19:00:00Z'), next = { id: 'x', opponent: 'Leeds', home: true, date: '2026-12-29T19:30:00Z' };
  const e = events({ players: [], season: { deals: [] }, matchday: { next, boro: { players: [{ name: 'A Player', status: 'out' }] } } }, now, other); assert.equal(e[0].title, 'Middlesbrough v Leeds'); assert.equal(e[1].body, 'A Player: out');
  assert.ok(checkName('Boro', [], other).error); assert.ok(checkName('Leeds', [], leeds).error);
});

test('each club keeps its own votes, league and saved settings', async () => {
  assert.notEqual(boro.store, leeds.store); assert.notEqual(PAGE.boro.saved, US.saved);
  assert.equal(boxName(leeds, '2027-01-01-everton'), '2027-01-01-everton'); assert.equal(boxName(boro, 'finish-2026-27'), 'boro:finish-2026-27');
  const at = p => { const a = clubFrom(new Request('https://x.test' + p)); return [a.club.id, a.path]; };
  assert.deepEqual(at('/votes/a'), ['leeds', '/votes/a']); assert.deepEqual(at('/boro/votes/a'), ['boro', '/votes/a']); assert.deepEqual(at('/boroughs'), ['leeds', '/boroughs']);
  const opened = [], env = { ASSETS: { fetch: async u => new Response(readFileSync(new URL('../public' + new URL(u).pathname, import.meta.url))) }, VOTES: { idFromName: n => (opened.push(n), n), get: () => ({ fetch: async () => Response.json({ finish: {} }) }) } };
  for (const c of [leeds, boro]) assert.equal((await vote(new Request('https://x.test/votes/finish-2026-27'), env, Date.now(), c)).status, 200); assert.deepEqual(opened, ['finish-2026-27', 'boro:finish-2026-27']);
});
test('rival names: every pattern fits its own club, and no club has a name for itself', () => {
  for (const c of Object.values(PAGE)) for (const [real, , re] of Object.values(c.rivals)) { assert.ok(re.test(real), real); assert.ok(!re.test(c.name) && !re.test(c.short), c.id); }
  assert.equal(PAGE.boro.rivals.su[1], 'Mackems'); assert.equal(PAGE.boro.rivals.nu[1], 'Geordies');
});
test('Boro: stories, names and fixtures are read from Boro\u2019s side', () => {
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { aboutClub } from './src/extract.mjs'; import { listedFixtures } from './src/matchday.mjs'; import { parseWiki, tableOf, codeOf } from './src/league.mjs'; import { topicFor } from './src/topics.mjs';
    const it = (title, desc = '') => ({ title, desc, body: '', tags: [], url: 'https://x.test/' }), strict = { strict: true }, L = { names: { MID: 'Middlesbrough', PNE: 'Preston North End', SUN: 'Wrexham' }, fixtures: [{ home: 'MID', away: 'PNE', date: '2027-01-01T15:00:00.000Z', tbc: true }, { home: 'PNE', away: 'SUN', date: '2027-01-02T15:00:00.000Z' }] };
    const wiki = '{{#invoke:Sports table|main' + Array.from({ length: 24 }, (_, i) => '|name_C' + i + '=[[Club ' + i + ']]\\n').join('') + '|result1=P\\n|result3=O\\n|result22=R\\n|text_P=Promotion to the [[Premier League]]\\n|text_O=Qualification for the Championship play-offs\\n|text_R=Relegation to League One\\n}}';
    console.log(JSON.stringify({ about: [aboutClub(it('Boro close in on a winger'), strict), aboutClub(it('Road closed in Middlesbrough town centre'), strict), aboutClub(it('Stevenage: Boro sign a winger'), strict)],
      fx: listedFixtures(L, [{ date: '2027-01-01', time: '15:00', opponent: 'Preston North End', home: true, comp: 'Championship' }, { date: '2027-01-09', time: '12:15', opponent: 'Sunderland', home: false, comp: 'FA Cup' }]), zones: parseWiki(wiki).zones, names: [tableOf({ names: L.names, results: {} }).find(t => t.code === 'MID').name, codeOf('Boro', L.names), codeOf('Preston', L.names)], topic: topicFor(it('Hellberg on the Riverside atmosphere'), false).topic }));`], { cwd: new URL('..', import.meta.url), env: { ...process.env, CLUB: 'boro' } }));
  assert.deepEqual(out.about, [true, false, false]); assert.deepEqual(out.fx.map(x => [x.opponent, x.home, x.comp, x.date, x.tbc]), [['Preston North End', true, 'Championship', '2027-01-01T15:00:00.000Z', false], ['Sunderland', false, 'FA Cup', '2027-01-09T12:15:00.000Z', false]]);
  assert.deepEqual(out.zones, { 1: 'up', 3: 'po', 22: 'down' }); assert.deepEqual(out.names, ['Boro', 'MID', 'MID'.replace('MID', 'PNE')]); assert.ok(out.topic);
});

test('a season page with other headings: signings, sales and loans are told apart by their columns', async () => {
  const { looseDeals } = await import('../src/season.mjs'), row = (...c) => '|-\n| ' + c.join(' || ') + '\n', tb = (heads, ...rows) => '{| class="wikitable"\n|-\n! ' + heads.join(' !! ') + '\n' + rows.join('') + '|}\n';
  const d = looseDeals('==Transfers==\n===First team===\n' + tb(['Date', 'Pos.', 'Player', 'From', 'Fee'], row('15 June 2026', 'LW', '{{flagicon|ECU}} [[Ann Example]]', '[[Some Town F.C.|Some Town]]', '£3,200,000')) + tb(['Date', 'Pos.', 'Player', 'To', 'Fee'], row('1 July 2026', 'GK', 'Bo Example', 'Released', '')) + '===Loans===\n' + tb(['Date from', 'Pos.', 'Player', 'To', 'Date until'], row('2 August 2026', 'CB', 'Cy Example', 'Port Vale', '30 June 2027')) + '===Academy===\n' + tb(['Date', 'Pos.', 'Player', 'From', 'Fee'], row('3 July 2026', 'CB', 'Di Example', 'X', '')));
  const styled = looseDeals('== Transfers and contracts ==\n=== In ===\n{| class="wikitable"\n! style="background:#E00000; color:#FFFFFF; " |Date\n! style="color:#FFF; " |Player\n! style="color:#FFF; " |From\n! style="color:#FFF; " |Fee\n|-\n! colspan="4" | [[X|First Team]]\n|-\n| 15 June 2026\n| [[Ed Example]]\n| Port Vale\n| Free\n|-\n! colspan="4" | [[X Under-21s and Academy|Academy]]\n|-\n| 16 June 2026\n| Flo Example\n| Port Vale\n| Free\n|}\n'); assert.deepEqual(styled.map(x => [x.name, x.type, x.club, x.fee]), [['Ed Example', 'in', 'Port Vale', 'Free']]);
  assert.deepEqual(d.map(x => [x.name, x.type, x.club, x.fee, x.until]), [['Ann Example', 'in', 'Some Town', '£3,200,000', null], ['Bo Example', 'out', null, 'Released', null], ['Cy Example', 'loan-out', 'Port Vale', null, '30 June 2027']]); assert.equal(d[0].page, 'Ann Example');
});

test('choosing a team: new people are asked, and anyone already using the app stays on Leeds', () => {
  const code = /let ASK=false;const US=\(\(\)=>\{[\s\S]*?\}\)\(\);/.exec(html)[0], start = (saved, hash = '') => new Function('CLUBS', 'localStorage', 'location', code + 'return [US.id,ASK]')(PAGE, Object.defineProperty({ ...saved }, 'getItem', { value: k => saved[k] ?? null }), { hash });
  assert.deepEqual(start({}), ['leeds', true]); assert.deepEqual(start({ 'leeds-seen': '{}' }), ['leeds', false]); assert.deepEqual(start({ 'our-end-team': 'boro', 'leeds-seen': '{}' }), ['boro', false]);
  assert.deepEqual(start({ 'our-end-team': 'gone' }), ['leeds', true]); assert.deepEqual(start({}, '#moved=x'), ['leeds', false]);
  assert.ok(html.includes('if(!ASK)load()'), 'nothing is saved or fetched before choosing');
});

test('Boro: injuries typed by hand, positions corrected, and a player left out once is not shown as injured', () => {
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { weighNews } from './src/matchday.mjs'; import { updateSquad } from './src/squad.mjs';
    const now = Date.parse('2027-01-01T10:00:00Z'), read = (name, status, why, date) => ({ side: 'boro', source: 'The Northern Echo', url: 'https://x.test/' + name, title: 't', date, players: [{ name, status, why }] }), state = { matchday: { last: { date: '2026-12-29T19:45:00Z' }, read: { a: read('Callum Brittain', 'out', null, '2026-12-19T13:00:00Z'), b: read('Riley McGree', 'out', 'foot', '2026-12-26T11:00:00Z') } } };
    const s = updateSquad({}, { now }); console.log(JSON.stringify([weighNews(state, 'boro', 'Middlesbrough', now).players.map(p => [p.name, p.status, p.why]), Object.values(s.book).find(e => e.name === 'Cruz Ibeh').pos]));`], { cwd: new URL('..', import.meta.url), env: { ...process.env, CLUB: 'boro' } }));
  assert.ok(!out[0].some(p => p[0] === 'Callum Brittain')); assert.ok(out[0].some(p => p[0] === 'Rokas Pukštas' && p[2] === 'hamstring')); assert.ok(out[0].some(p => p[0] === 'Riley McGree')); assert.equal(out[1], 'FW');
});
test('Boro: contracts and past results are complete', () => {
  const c = JSON.parse(read('public/boro/contracts.json')), h = JSON.parse(read('public/boro/history.json'));
  for (const p of c.players) { assert.ok(/^https:/.test(p.url), p.n); if (!p.loan) for (const [d, y] of p.deals) assert.ok(/^20\d\d-\d\d-\d\d$/.test(d) && y >= 2026 && y < 2033, p.n); }
  assert.ok(h.games.length > 1250); for (const g of h.games) assert.ok(/^\d{4}-\d\d-\d\d$/.test(g[0]) && g[1] && [0, 1].includes(g[2]) && g[3] >= 0 && g[4] >= 0 && [0, 1].includes(g[5]), g.join());
});

test('home screen icon: blue for Leeds, red for Boro, and installed Leeds apps are not changed', () => {
  const m = f => JSON.parse(readFileSync(new URL('../public/' + f, import.meta.url))), old = m('manifest.webmanifest'), leeds = m('leeds.webmanifest'), boro = m('boro/manifest.webmanifest');
  assert.deepEqual([old.id, old.start_url], ['./', './']); assert.deepEqual({ ...leeds, start_url: './' }, old); assert.equal(leeds.start_url, './?team=leeds');
  assert.notEqual(boro.id, old.id); assert.equal(boro.start_url, '../?team=boro'); assert.equal(boro.name, old.name); for (const i of boro.icons) readFileSync(new URL('../public/boro/' + i.src, import.meta.url));
  const code = /try\{const L=localStorage,q=[\s\S]*?\}catch\{\}/.exec(html)[0], open = (saved, search) => { const L = Object.defineProperties({ ...saved }, { getItem: { value: k => L[k] ?? null }, setItem: { value: (k, v) => { L[k] = v; } } }); new Function('localStorage', 'location', 'document', code)(L, { search }, { documentElement: { dataset: {} } }); return L['our-end-team']; };
  assert.equal(open({}, '?team=boro'), 'boro'); assert.equal(open({}, '?team=leeds'), 'leeds'); assert.equal(open({}, ''), undefined); assert.equal(open({}, '?team=arsenal'), undefined);
  assert.equal(open({ 'our-end-team': 'leeds' }, '?team=boro'), 'leeds'); assert.equal(open({ 'leeds-seen': '{}' }, '?team=boro'), undefined); // a saved choice, or using the app before there was one, always wins
});
