// Team sheets: read from the club's page, checked against Sky, and used for man of the match. The names are real, the page is a small made-up copy.
import test from 'node:test'; import assert from 'node:assert/strict';
import { parseClubSheet, parseSkySheet, sides, updateSheets, sheetView, matchPages, known } from '../src/teams.mjs';
import { voteFor, openFor } from '../worker/votes.js'; import { matchTime, tick } from '../worker/index.js';
import { matchdayView } from '../src/matchday.mjs';
const xi = ['James Trafford', 'Jayden Bogle', 'Melvin Bard', 'Tarik Muharemović', 'Nico Elvedi', 'James Justin', 'Ilia Gruev', 'Sean Longstaff', 'Ao Tanaka', 'Harry Wilson', 'Dominic Calvert-Lewin'], bench = ['Noah Okafor', 'Joe Rodon', 'Jaka Bijol'], squad = [...xi, ...bench, 'Ethan Ampadu', 'Rory Mahady'];
const other = [...Array(14)].map((_, i) => `Some Villan${String.fromCharCode(97 + i)}`), KO = '2026-12-26T12:30:00.000Z', PAGE = '/en/matches/mens/aston-villa-fc-v-leeds-united-fc-premier-league-20261226';
const player = (n, id, sub) => { const [a, ...b] = n.split(' '); return `{"id":"${id}","firstName":"${a}","lastName":"${b.join(' ')}","shirtNumber":${+id.slice(1) + 1},"position":"${sub ? 'Substitute' : 'Defender'}","events":[],"isCaptain":false}`; };
const club = (on = true) => { const t = [...other.map((n, i) => player(n, 'v' + i, i > 10)), ...[...xi, ...bench].map((n, i) => player(n, 'l' + i, i > 10)), on ? '{"sortOrder":1,"event":"SubOn","playerId":"l11","playerName":"Noah Okafor","playerShirtNumber":12,"minute":"62\'","clubId":"x"}' : ''].join(','); const half = t.length >> 1; return [t.slice(0, half), t.slice(half)].map(x => `<script>self.__next_f.push([1,${JSON.stringify(x)}])</script>`).join(''); };
const dt = (n, i, on) => `<dt class=" n " > ${i + 1} </dt> <dd><span class="sdc-site-team-lineup__player-initial" title="${n.split(' ')[0]}" > ${n[0]} </span> <span class="sdc-site-team-lineup__player-surname"> ${n.split(' ').slice(1).join(' ')} </span>${on ? `<span class="x sdc-site-team-lineup__item-event-icon--sub-on" ></span><span class="sdc-site-team-lineup__event_time" aria-hidden="true">${on}&#x27;</span>` : ''}</dd>`;
const sky = (l = xi) => [other, [...l, ...bench]].map(t => `<div class="sdc-site-team-lineup__col">${t.slice(0, 11).map((n, i) => dt(n, i)).join('')}<h5 class="sdc-site-team-lineup__players--subs">${t.slice(11).map((n, i) => dt(n, i + 11, n === 'Noah Okafor' && 62)).join('')}</h5></div>`).join('');
const web = (pages) => async u => { u = String(u); if (u.endsWith('robots.txt')) return new Response(''); const k = Object.keys(pages).find(p => u.endsWith(p)); return k ? new Response(pages[k]) : new Response('', { status: 404 }); };
const state = () => ({ book: Object.fromEntries(squad.map(n => [n, { name: n, status: 'here' }])), matchday: { fixtures: [], last: { opponent: 'Aston Villa', home: false, comp: 'Premier League', date: KO } } });
const all = { '/en/matches/mens/results': `<a href="${PAGE}">`, [PAGE]: club(), '/leeds-united-results': '<a href="/football/aston-villa-vs-leeds-united/56196">', '/teams/56196': sky() };
test('team sheet: who started, came on and stayed on the bench', () => {
  for (const t of [parseClubSheet(club()), parseSkySheet(sky())]) { const { us, them } = sides(t, squad); assert.deepEqual([us.xi.map(p => p.name), us.subs.filter(p => p.on).map(p => p.name + p.on), us.subs.filter(p => !p.on).length, them.xi.length], [xi, ['Noah Okafor62'], 2, 11]); }
  assert.equal(parseClubSheet('<html>no team yet</html>'), null); assert.equal(parseSkySheet('<html></html>'), null); assert.equal(known('J Trafford', squad), 'James Trafford'); assert.deepEqual(matchPages(`href="${PAGE}"`), { 20261226: PAGE });
});
test('team sheet: checked with Sky, and final only once the match is over', async () => {
  const s = state(), run = (h, p = all) => updateSheets(s, { f: web(p), now: +new Date(KO) + h * 36e5 }); await run(1.8); const k = Object.keys(s.matchday.sheets)[0]; assert.deepEqual([s.matchday.sheets[k].final, s.matchday.sheets[k].by], [false, ['Leeds United (official)', 'Sky Sports']]);
  await run(2.5); assert.equal(s.matchday.sheets[k].final, true);
  const v = sheetView(s, { date: KO }, squad, [{ name: 'Ethan Ampadu', status: 'suspended' }]); assert.deepEqual(v.missing, [{ name: 'Ethan Ampadu', status: 'suspended' }, { name: 'Rory Mahady' }]);
  const only = state(); await updateSheets(only, { f: web({ ...all, [PAGE]: '' }), now: +new Date(KO) + 3 * 36e5 }); assert.deepEqual(Object.values(only.matchday.sheets)[0].by, ['Sky Sports']);
  const early = state(); early.matchday.fixtures = [early.matchday.last]; delete early.matchday.last; await updateSheets(early, { f: web({ ...all, [PAGE]: '' }), now: +new Date(KO) - 36e5 }); assert.ok(!Object.values(early.matchday.sheets)[0].us); // Sky's old line-up is not used before kick-off
});
test('man of the match: only players who played, once the sheet is final', () => {
  const sheet = final => ({ final, started: [{ name: 'A' }], on: [{ name: 'B' }], unused: [{ name: 'C' }], missing: [] }), data = { squad: [{ name: 'A' }, { name: 'C' }, { name: 'D', out: true }], matchday: { last: { id: 'm', date: KO, sheet: sheet(true) } } };
  assert.deepEqual(openFor(data, 'm', +new Date(KO) + 3 * 36e5).players, ['A', 'B']); assert.deepEqual(voteFor(data, { sheet: sheet(false) }), ['A', 'B', 'C']); assert.deepEqual(voteFor(data, {}), ['A', 'C']);
});
test('timer: looks more often around a match', async () => {
  const at = m => +new Date(KO) + m * 6e4, d = (sheet, m = -60) => ({ updated: new Date(at(m) - 20 * 6e4).toISOString(), matchday: { next: { date: KO, sheet } } });
  assert.ok(matchTime(d(), at(-60))); assert.ok(!matchTime(d({ final: false }), at(-30))); assert.ok(!matchTime(d(), at(-90))); assert.ok(matchTime(d({ final: false }), at(125))); assert.ok(!matchTime(d({ final: true }), at(125)));
  const env = x => ({ GITHUB_KEY: 'k', ASSETS: { fetch: async () => Response.json(x) } }), ok = async () => new Response(null, { status: 204 });
  assert.equal(await tick(env(d()), ok, at(-60), false), 'Update started'); assert.equal(await tick(env(d({ final: true }, 300)), ok, at(300), false), null);
});
test('fixtures: every match to the end of the season', () => {
  const fixtures = [...Array(22)].map((_, i) => ({ opponent: 'Club ' + i, home: true, comp: 'Premier League', date: new Date(+new Date(KO) + (i + 1) * 7 * 864e5).toISOString() })); assert.equal(matchdayView({ matchday: { fixtures } }, +new Date(KO)).fixtures.length, 22);
});
