import test from 'node:test'; import assert from 'node:assert/strict';
import { recordOf, formOf, journey, parseWiki, parseCsv, codeOf, tableOf, oddsOf, nextWeek, ukTime, season, updateLeague, leagueView } from '../src/league.mjs';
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

import { parseSeason, readTable, seasonView, loansOut } from '../src/season.mjs';
const SEASON = `===FA Cup===
{{football box collapsible
| round = [[X#Third round|Third round]]
| date = 9 January 2027
| team1 = Leeds United
| score =
| team2 = [[Crystal Palace F.C.|Crystal Palace]]
}}
===EFL Cup===
{{football box collapsible
| round      = [[X#Second round|Second round]]
| date       = 25 August 2026
| team1      = [[Nottingham Forest F.C.|Nottingham Forest]]
| score      = 0–2
| team2      = Leeds United
| result     = W
}}
== Transfers ==
=== In ===
{| class="wikitable"
|-
! Date
! Pos.
! Name
! From
! Fee
! {{abbr|Ref.|Reference}}
|-
| 17 July 2026 || DF || {{flagicon|BIH}} [[Tarik Muharemović]] || {{fbaicon|ITA}} [[US Sassuolo Calcio|Sassuolo]] || £34,000,000 || <ref>{{cite news |title=A |url= https://l.co/tarik |access-date=17 July 2026}}</ref>
|}
===Out===
{| class="wikitable"
|-
! Date
! Pos.
! Name
! To
! Fee
! {{abbr|Ref.|Reference}}
|-
| rowspan="3"|30 June 2026 || MF || {{flagicon|SCO}} Devon Brockie || rowspan="2"|Unattached || rowspan="2"|Released || <ref name="Retained List">{{cite news |title=R |url=https://l.co/retained |date=10 June 2026}}</ref>
|-
| DF || {{flagicon|ENG}} [[Sam Byram]] || <ref name="Retained List" />
|-
| GK || {{flagicon|WAL}} [[Karl Darlow]] || {{fbaicon|ENG}} [[Manchester United F.C.|Manchester United]] || Free || <ref>{{cite news |url= https://l.co/darlow }}</ref>
|-
| 22 July 2026 || DF || {{flagicon|AUT}} [[Maximilian Wöber]] || colspan=2|Released || <ref>{{cite news |url= https://l.co/max }}</ref>
|}
===Loan out===
{| class="wikitable"
|-
!Date from
!Date to
!Pos.
!Name
!To
!{{abbr|Ref.|Reference}}
|-
| 7 July 2026 || rowspan="2" | 30 June 2027 || FW || {{flagicon|ENG}} [[Harry Gray (footballer, born 2008)|Harry Gray]] || {{fbaicon|ENG}} [[Sheffield Wednesday F.C.|Sheffield Wednesday]] || <ref>{{cite news |url= https://l.co/gray }}</ref>
|-
| 5 August 2026 || MF || {{flagicon|WAL}} [[Charlie Crew]] || {{fbaicon|ENG}} [[Walsall F.C.|Walsall]] || <ref>{{cite news |url=https://l.co/crew}}</ref>
|-
| 28 August 2026 || 29 October 2026{{Efn|On 29 September, extended.}} || DF || {{flagicon|ENG}} Coban Bird || {{fbaicon|ENG}} [[Emley A.F.C.|Emley]] || <ref>{{cite news |url=https://l.co/bird}}</ref>
|}
==Awards==`;
test('season page: merged cells, fees, releases, cup results and loans still running', () => {
  const s = parseSeason(SEASON), d = n => s.deals.find(x => x.name === n), now = Date.parse('2026-12-25');
  assert.equal(s.deals.length, 8); assert.deepEqual([d('Tarik Muharemović').club, d('Tarik Muharemović').fee, d('Tarik Muharemović').url], ['Sassuolo', '£34,000,000', 'https://l.co/tarik']);
  assert.deepEqual([d('Sam Byram').club, d('Sam Byram').fee, d('Sam Byram').date.slice(0, 10), d('Sam Byram').url], [null, 'Released', '2026-06-30', 'https://l.co/retained']);
  assert.deepEqual([d('Karl Darlow').club, d('Karl Darlow').fee, d('Maximilian Wöber').club, d('Maximilian Wöber').fee], ['Manchester United', 'Free', null, 'Released']);
  assert.deepEqual([d('Charlie Crew').until, d('Coban Bird').until, d('Harry Gray').page], ['30 June 2027', '29 October 2026', 'Harry Gray (footballer, born 2008)']);
  assert.deepEqual(s.cups.map(c => [c.comp, c.round, c.home, c.opponent, c.us, c.them, c.r]), [['EFL Cup', 'Second round', false, 'Nottingham Forest', 2, 0, 'W']]);
  const state = { season: s, moves: [{ name: 'New Man', type: 'joined', club: 'Ajax', date: '2027-01-05T10:00:00Z', by: ['BBC Sport', 'Sky Sports'] }, { name: 'Tarik Muharemovic', type: 'joined', club: 'Sassuolo', date: '2026-07-18T10:00:00Z', by: ['x'] }] };
  assert.deepEqual(loansOut(state, now).map(x => x.name), ['Harry Gray', 'Charlie Crew']); const v = seasonView(state, now); assert.equal(v.deals.length, 9); assert.equal(v.deals[0].by, 'BBC Sport and Sky Sports');
  assert.throws(() => parseSeason('vandalised'));
});
test('form, home and away records, and the week by week position', () => {
  const g = (home, away, x, y, d) => ({ home, away, s: [x, y], date: `2026-09-0${d}T14:00:00Z` }), G = [g('LEE', 'HUL', 2, 0, 1), g('HUL', 'LEE', 1, 1, 2), g('ARS', 'LEE', 3, 0, 3)];
  assert.deepEqual(formOf(G, 'LEE'), ['W', 'D', 'L']); assert.deepEqual(recordOf(G, 'LEE', 'away'), { p: 2, w: 0, d: 1, l: 1, f: 1, a: 4 }); assert.equal(recordOf(G, 'HUL', 'home').d, 1);
  const L = { names: C, results: { LEE_HUL: [2, 0], ARS_LEE: [3, 0] }, fixtures: [{ week: 1, home: 'LEE', away: 'HUL', date: '2026-08-22T14:00:00Z' }, { week: 2, home: 'ARS', away: 'LEE', date: '2026-08-29T14:00:00Z' }, { week: 3, home: 'LEE', away: 'EVE', date: '2026-09-05T14:00:00Z' }] };
  const j = journey(L, 'LEE', Date.parse('2026-09-01')); assert.deepEqual(j.map(x => [x.week, x.pos, x.pts, x.opp, x.home, x.s]), [[1, 1, 3, 'Hull', true, [2, 0]], [2, 2, 3, 'Arsenal', false, [0, 3]]]);
});
