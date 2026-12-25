import test from 'node:test'; import assert from 'node:assert/strict';
import { parseWiki, parseCsv, codeOf, tableOf, oddsOf, nextWeek, ukTime, season, updateLeague, leagueView } from '../src/league.mjs';
const C = { ARS: 'Arsenal', AVL: 'Aston Villa', BOU: 'Bournemouth', BRE: 'Brentford', BHA: 'Brighton & Hove Albion', CHE: 'Chelsea', COV: 'Coventry City', CRY: 'Crystal Palace', EVE: 'Everton', FUL: 'Fulham', HUL: 'Hull City', IPS: 'Ipswich Town', LEE: 'Leeds United', LIV: 'Liverpool', MCI: 'Manchester City', MUN: 'Manchester United', NEW: 'Newcastle United', NFO: 'Nottingham Forest', SUN: 'Sunderland', TOT: 'Tottenham Hotspur' };
const page = extra => `intro\n{{#invoke:Sports table|main|style=WDL\n${Object.entries(C).map(([k, n]) => `|name_${k}=[[${n} F.C.|${n}]]`).join('\n')}
|result1=CLLS|result2=CLLS|result5=ELLS|result18=REL|result19=REL|result20=REL
|col_CLLS=green1  |text_CLLS=Qualification for the {{nowrap|[[2027–28 UEFA Champions League#League phase|Champions League league phase]]}}
|col_ELLS=blue1   |text_ELLS=Qualification for the {{nowrap|[[2027–28 UEFA Europa League#League phase|Europa League league phase]]}}
<!--|col_ECLPO=yellow1 |text_ECLPO=[[Conference League]]-->
|col_REL=red1     |text_REL=Relegation to [[EFL Championship]]
|match_ARS_CHE=[[Arsenal F.C.–Chelsea F.C. rivalry|2–1]]
|match_ARS_TOT=[[North London derby|a]]
|match_ARS_LEE=
|match_LEE_FUL=4–0<ref>{{cite web |date=1–2 May}}</ref>
|match_LEE_HUL=1–1
${extra || ''}}}`;
test('table: results, points, order and European places', () => {
  const w = parseWiki(page('|adjust_points_CHE=-2')), t = tableOf(w), of = c => t.find(x => x.code === c);
  assert.deepEqual(w.results, { ARS_CHE: [2, 1], LEE_FUL: [4, 0], LEE_HUL: [1, 1] });
  assert.deepEqual([t[0].name, t[0].p, t[0].w, t[0].d, t[0].gd, t[0].pts, t[0].zone], ['Leeds', 2, 1, 1, 4, 4, 'cl']); assert.equal(of('CHE').pts, -2); assert.equal(t[4].zone, 'el'); assert.equal(t[19].zone, 'down'); assert.equal(t[9].zone, null); assert.equal(t[4].pos, t[5].pos);
  assert.throws(() => parseWiki('nothing here'));
});
test('every source’s spelling finds the right club', () => {
  const all = { 'Man City': 'MCI', 'Man United': 'MUN', "Nott'm Forest": 'NFO', Tottenham: 'TOT', Brighton: 'BHA', Leeds: 'LEE', Hull: 'HUL', Ipswich: 'IPS', Coventry: 'COV', Newcastle: 'NEW', 'Hull City AFC': 'HUL', 'AFC Bournemouth': 'BOU', 'Brighton & Hove Albion FC': 'BHA', 'Sunderland AFC': 'SUN', 'Manchester United FC': 'MUN', 'Brighton and Hove Albion': 'BHA', 'Crystal Palace': 'CRY', Barnsley: null };
  for (const [n, c] of Object.entries(all)) assert.equal(codeOf(n, C), c, n);
});
const csv = '\uFEFFDiv,Date,Time,HomeTeam,AwayTeam,Referee,B365H,B365D,B365A,BFDH,BFDD,BFDA,PPH,PPD,PPA,AvgH,AvgD,AvgA\nE0,26/12/2026,12:30,Aston Villa,Leeds,R Jones,2.15,3.5,3.25,2.2,3.5,3.2,,,,2.16,3.45,3.2\nE1,26/12/2026,12:30,Derby,Stoke,X,2,3,4,2,3,4,2,3,4,2,3,4\n';
test('odds: known bookmakers only, and chances that add up to 100', () => {
  const r = parseCsv(csv); assert.equal(r.length, 1); const o = oddsOf(r[0]);
  assert.deepEqual(o.books.map(b => b.name), ['Bet365', 'Betfred']); assert.deepEqual(o.chance, [44, 27, 29]); assert.equal(oddsOf({}), null);
});
test('game week: UK times, and a postponed match does not hold the week back', () => {
  assert.equal(ukTime('2026-12-26', '12:30'), '2026-12-26T12:30:00.000Z'); assert.equal(ukTime('2027-04-10', '15:00'), '2027-04-10T14:00:00.000Z'); assert.equal(season(Date.parse('2027-02-01')).dash, '2026-27');
  const wk = (week, day, n = 10) => Array.from({ length: n }, () => ({ week, date: day + 'T15:00:00Z' })), F = [...wk(16, '2026-12-19', 9), { week: 16, date: '2027-02-10T19:30:00Z' }, ...wk(17, '2026-12-26'), ...wk(18, '2026-12-30')];
  assert.equal(nextWeek(F, Date.parse('2026-12-25')).no, 17); assert.equal(nextWeek(F, Date.parse('2026-12-26T16:00:00Z')).no, 17); assert.equal(nextWeek(F, Date.parse('2026-12-27')).no, 18);
});
test('league: put together, and a broken source keeps the last copy', async () => {
  const now = Date.parse('2026-12-25T09:00:00Z'), k = Object.keys(C), F = []; for (const h of k) for (const a of k) if (h !== a) F.push({ round: `Matchday ${h === 'AVL' && a === 'LEE' ? 17 : 30}`, date: h === 'AVL' && a === 'LEE' ? '2026-12-26' : '2027-03-20', time: '15:00', team1: C[h] + ' FC', team2: C[a] + ' FC' });
  let down = false; const f = async u => { u = String(u); if (/robots/.test(u)) return new Response('', { status: 404 }); if (down) return new Response('x', { status: 500 });
    if (/wikipedia/.test(u)) return Response.json({ query: { pages: [{ revisions: [{ slots: { main: { content: page() } } }] }] } });
    if (/openfootball/.test(u)) return Response.json({ matches: F }); if (/fixtures.csv/.test(u)) return new Response(csv);
    return new Response('Div,HomeTeam,AwayTeam,FTHG,FTAG\nE0,Leeds,Fulham,4,0\nE0,Leeds,Hull,2,1\nE0,Everton,Fulham,0,0'); };
  const state = { matchday: { fixtures: [{ opponent: 'Aston Villa', home: false, comp: 'Premier League', date: '2026-12-26T12:30:00.000Z' }] } }; await updateLeague(state, { f, now });
  const v = leagueView(state, now); assert.equal(v.table[0].pts, 6); assert.deepEqual([v.week.no, v.week.matches[0].home, v.week.matches[0].us, v.week.matches[0].date, v.them], [17, 'Aston Villa', true, '2026-12-26T12:30:00.000Z', 'AVL']); assert.equal(v.odds.books[0].odds[0], 2.15);
  down = true; await updateLeague(state, { f, now: now + 36e5 }); assert.deepEqual(leagueView(state, now).table, v.table);
});
