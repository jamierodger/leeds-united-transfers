// The last match: score, scorers, stats, facts, quotes and records. The page and the stories are small made-up copies.
import { readFileSync } from 'node:fs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process';
import { parseStats, bestLine, quotesFrom, recordsFrom, factsOf, pickQuotes, pickRecords, updateReport, reportView } from '../src/report.mjs'; import { addDetails } from '../src/details.mjs';
const stat = (k, h, a) => `<div><h4>${k}</h4><div><div><span>Hull City:</span>${h}</div><div><span>Leeds:</span>${a}</div></div></div>`, goal = (n, ...m) => `<li>${n} (${m.map(([t, x = '']) => `<span><span aria-hidden="true">${t}&#x27;</span><span class="hide">${t}th minute</span></span>${x}`).join(', ')})</li>`;
const page = (a, b, ga = '', gb = '', ft = 'FT') => `<script>var x = "Shots 9 9"</script><main><h1>Hull City vs Leeds United; Premier League</h1><span>${ft}</span><p>Hull City vs Leeds United. Premier League.</p><p>MKM Stadium, <span>Attendance:<span>Attendance</span> 24,468.</span></p><h4><a>Hull City</a><span>${a}</span></h4><ul>${ga}</ul><h4><a>Leeds</a><span>${b}</span></h4><ul>${gb}</ul><h2>Match Stats</h2>${stat('Possession', '29.1%', '70.9%')}${stat('Expected goals (xG)', '0.14', '2.31')}${stat('Shots', '2', '15')}${stat('Shots on target', '2', '6')}${stat('Corners', '2', '7')}${stat('Yellow cards', '3', '0')}${stat('Red cards', '0', '0')}</main>`;
const five = goal('D Calvert-Lewin', ['5', ' pen']) + goal('J Justin', ['37']) + goal('A Stach', ['80'], ['90+2']);
test('last match: score, scorers, crowd and stats, and scorers only when they add up', () => {
  const s = parseStats(page(1, 4, goal('M Crooks', ['50']), five)); assert.deepEqual(s.score, [1, 4]); assert.equal(s.crowd, '24,468');
  assert.deepEqual(s.goals, [[{ name: 'M Crooks', at: [{ min: '50' }] }], [{ name: 'D Calvert-Lewin', at: [{ min: '5', pen: true }] }, { name: 'J Justin', at: [{ min: '37' }] }, { name: 'A Stach', at: [{ min: '80' }, { min: '90+2' }] }]]);
  assert.deepEqual(s.stats.slice(0, 3), [['Possession', '29.1%', '70.9%'], ['Expected goals', '0.14', '2.31'], ['Shots', '2', '15']]); assert.equal(s.stats.length, 7);
  assert.equal(parseStats(page(1, 5, '', five)).goals, null); assert.equal(parseStats('<p>Nothing</p>').score, null);
});
const people = [{ name: 'Nico Elvedi', role: 'Leeds' }, { name: 'Anton Stach', role: 'Leeds' }, { name: 'Daniel James', role: 'Leeds' }, { name: 'Daniel Farke', role: 'Leeds manager' }, { name: 'Regan Slater', role: 'Hull City' }, { name: 'Sergej Jakirovic', role: 'Hull City manager' }];
const who = (title, ...paras) => quotesFrom({ title, paras }, people).map(q => [q.name, q.text]);
test('quotes: always the right person, or nobody', () => {
  assert.deepEqual(who('x', 'Farke said: “I am so proud of the supporters tonight. They were outstanding from the first minute.”'), [['Daniel Farke', 'I am so proud of the supporters tonight. They were outstanding from the first minute.']]);
  assert.deepEqual(who('x', '"It was a very special moment for me and my family," said defender Nico Elvedi after the game.'), [['Nico Elvedi', 'It was a very special moment for me and my family.']]);
  assert.deepEqual(who('x', 'Hull boss Sergej Jakirovic admitted his side were second best.', '“We were never in the game and that is embarrassing for us as a team.”'), [['Sergej Jakirovic', 'We were never in the game and that is embarrassing for us as a team.']]);
  assert.deepEqual(who('Farke on a perfect night', '“It was a perfect performance from the first minute to the last,” he said.')[0][0], 'Daniel Farke');
  assert.deepEqual(who('Farke and Elvedi on a perfect night', '“It was a perfect performance from the first minute to the last,” he said.'), []); // could be either
  assert.deepEqual(who('x', 'Farke said Elvedi told him: “It was the best night of my career at this club.” Stach added a joke.'), []); // three names, too close to call
  assert.deepEqual(who('x', '“It was the best night I have ever had at this football club.”'), []); // nobody named
  assert.deepEqual(who('x', 'Troy Deeney said: “He has been the best left-back in the division this season, no question.”')[0][0], 'Troy Deeney');
  assert.deepEqual(who('x', 'James said: “What a brilliant team performance that was from start to finish.”')[0][0], 'Daniel James');
  assert.deepEqual(who('x', 'He called them "really good" and said the best set-up in October led to a "very special" win, Farke said.'), []); // the writer's own words
  assert.deepEqual(who('Every word Daniel Farke said after the win', 'On the fans:', '“The supporters were outstanding from the first minute to the last.”').map(x => x[0]), ['Daniel Farke']);
  assert.equal(bestLine('We will see about the transfer window in January and who comes in.'), null); assert.equal(bestLine('Good.'), null); assert.ok(bestLine('word '.repeat(60) + '.') === null);
});
test('quotes and records: no repeats, two at most from one story, and not all from one person', () => {
  const q = (name, role, text, url, score = 1) => ({ name, role, text, url, source: 's', score });
  const out = pickQuotes([q('Daniel Farke', 'Leeds manager', 'I am so proud of the supporters tonight', 'a', 9), q('Daniel Farke', 'Leeds manager', 'So proud of the supporters here tonight', 'b', 8), q('Daniel Farke', 'Leeds manager', 'The second half was controlled and mature', 'c', 7), q('Daniel Farke', 'Leeds manager', 'Everybody wants more minutes, naturally', 'd', 6), q('Troy Deeney', null, 'Best left-back in the division', 'e'), q('Anton Stach', 'Leeds', 'Two goals feels fantastic', 'a', 5)]);
  assert.deepEqual(out.map(x => x.url), ['a', 'a', 'e', 'c']);
  const R = (...p) => recordsFrom({ paras: p }, 'Hull City').map(r => r.text);
  assert.deepEqual(R('Leeds ended Hull City’s unbeaten home record in the Premier League.', 'It was the first time since 2020 that Leeds had scored five away from home.', 'Nico Elvedi scored his first goal for the club.').length, 3);
  assert.deepEqual(R('Leeds want a club-record signing for the first time since 2022.', 'Could Leeds set a new record next week?', 'It was a cold night in Hull with a big crowd.', '“It was the first time since I joined that Leeds won here,” he said.'), []);
  assert.equal(pickRecords([{ text: 'Leeds ended Hull City’s unbeaten home record.', url: 'a', score: 3 }, { text: 'Hull City’s unbeaten home record was ended by Leeds.', url: 'b', score: 2 }]).length, 1);
});
const G = (date, opponent, home, us, them) => ({ date, opponent, home, us, them });
test('facts: worked out from results, and silent about seasons that are missing', () => {
  const old = [G('1999-08-14', 'York', false, 6, 0), G('2020-12-29', 'West Brom', false, 5, 0), G('2024-03-01', 'Hull', true, 3, 1)], now = [G('2026-08-20', 'Hull', true, 2, 1), G('2026-12-19', 'Fulham', true, 3, 0), G('2026-12-29', 'Hull', false, 5, 0)], x = { date: '2026-12-29T19:30:00Z' }, o = { whole: '1993-08-01', since: '1993-08-01', season: '2026-08-01' };
  const f = factsOf(x, [...old, ...now], o); assert.equal(f[0], 'Leeds’s biggest away league win since 5–0 at West Brom on 29 December 2020.'.replace('Leeds’s', 'Leeds’')); assert.ok(f.includes('3 league wins in a row.')); assert.ok(f.includes('2 league clean sheets in a row.')); assert.ok(f.includes('Leeds beat Hull home and away this season.'));
  assert.ok(!factsOf(x, [...old, ...now], { ...o, whole: '2021-08-01' }).some(t => /since/.test(t))); assert.deepEqual(factsOf({ date: '2026-12-30T19:30:00Z' }, now, o), []);
  assert.match(factsOf(x, now, o)[0], /since at least 1993/); assert.ok(!factsOf(x, now, { ...o, whole: '1998-08-01' }).some(t => /at least/.test(t)));
});
test('last match: collected once, kept apart for each match, and quiet when a site fails', async () => {
  const ko = '2026-12-29T19:30:00.000Z', now = Date.parse('2026-12-30T10:00:00Z'), hits = [];
  const state = { book: Object.fromEntries(['Anton Stach', 'James Justin', 'Dominic Calvert-Lewin'].map(n => [n, { name: n, status: 'here' }])), reports: [{ title: 'Farke ‘so proud’ after Hull rout', url: 'https://n.co/a', source: 'Leeds Live', date: '2026-12-29T22:30:00.000Z', category: 'Matches' }, { title: 'Leeds v Everton preview', url: 'https://n.co/b', source: 'Leeds Live', date: '2026-12-30T08:00:00.000Z', category: 'Matches' }],
    matchday: { last: { opponent: 'Hull City', home: false, date: ko, comp: 'Premier League' }, fixtures: [{ opponent: 'Everton', home: true, date: '2027-01-01T20:00:00.000Z' }], sheets: { '2026-12-29-hull-city': { us: { xi: [], subs: [] }, them: { xi: [{ name: 'Matt Crooks' }], subs: [] } } } } };
  const f = async u => { u = String(u); hits.push(u); const ok = t => ({ ok: true, url: u, text: async () => t }); if (/robots/.test(u)) return ok(''); if (/leeds-united-results/.test(u)) return ok('<a href="/football/hull-city-vs-leeds-united/559619">x</a>'); if (/\/stats\//.test(u)) return ok(page(1, 4, goal('M Crooks', ['50']), five)); if (/\/report\//.test(u)) return ok('<h3>Jakirovic: We were poor</h3><p>Hull City boss Sergej Jakirovic:</p><p>"We were never in the game and that is embarrassing for all of us."</p><p>Man-of-the-match Anton Stach to Sky Sports:</p><p>"It was a fantastic night and the fans were brilliant."</p>'); if (/n\.co\/a/.test(u)) return ok('<p>Farke said: “I am so proud of the supporters tonight, they were outstanding at Hull.”</p><p>Leeds ended the unbeaten home record of Hull City on the night.</p>'); throw new Error('down'); };
  await updateReport(state, [], { f, now }); const R = state.matchday.reports['2026-12-29-hull-city']; assert.deepEqual(R.score, [4, 1]); assert.equal(R.goals.us[0].name, 'Dominic Calvert-Lewin'); assert.equal(R.goals.them[0].name, 'Matt Crooks'); assert.deepEqual(R.stats[2], ['Shots', '15', '2']); assert.equal(R.final, true); assert.ok(!hits.some(u => /n\.co\/b/.test(u)));
  const n = hits.length; await updateReport(state, [], { f, now: now + 36e5 }); assert.equal(hits.length, n); // nothing is read twice
  const md = addDetails({ ...state, tv: {} }, { fixtures: [], next: null }, null, now); assert.deepEqual([md.last.us, md.last.them], [4, 1]); assert.deepEqual(md.last.report.quotes.map(q => [q.name, q.role]), [['Daniel Farke', 'Leeds manager'], ['Anton Stach', 'Leeds'], ['Sergej Jakirovic', 'Hull City manager']]); assert.equal(md.last.report.records[0].url, 'https://n.co/a'); assert.equal(md.last.report.crowd, '24,468');
  delete state.matchday.reports; await updateReport(state, [], { f: async () => { throw new Error('down'); }, now }); assert.equal(state.matchday.reports['2026-12-29-hull-city'].score, undefined);
  assert.equal(reportView({ matchday: {} }, { id: 'x', date: ko, comp: 'FA Cup', us: 1 }, null), null);
});
test('last match: facts do not wait for the league results, and a late report is tried again', async () => {
  const x = { id: 'x', date: '2026-12-29T19:30:00Z', comp: 'Premier League', us: 5, them: 0, home: false, opponent: 'Hull City' }, r = reportView({ matchday: { reports: { x: { score: [5, 0] } } } }, x, { results: [{ date: '2026-12-26T12:30:00Z', opponent: 'Aston Villa', home: false, us: 0, them: 2, comp: 'Premier League' }] }); assert.match(r.facts[0], /biggest away league win since 5–0 at West Brom/);
  const ko = Date.parse('2027-01-01T15:00:00Z'), state = { book: {}, reports: [], matchday: { last: { opponent: 'Hull City', home: false, date: new Date(ko).toISOString(), comp: 'Premier League' }, fixtures: [] } }; let up = false, tries = 0;
  const f = async u => { u = String(u); const ok = t => ({ ok: true, url: u, text: async () => t }); if (/robots/.test(u)) return ok(''); if (/\/report\//.test(u)) { tries++; return up ? ok('<p>Leeds manager Daniel Farke:</p><p>"I am so proud of the supporters here at Hull tonight."</p>') : { ok: false, status: 404, url: u, text: async () => '' }; } if (/\/stats\//.test(u)) return ok(page(1, 4, goal('M Crooks', ['50']), five)); return ok('<a href="/football/hull-city-vs-leeds-united/559619">x</a>'); };
  await updateReport(state, [], { f, now: ko + 2.1 * 36e5 }); up = true; await updateReport(state, [], { f, now: ko + 3 * 36e5 }); await updateReport(state, [], { f, now: ko + 4 * 36e5 }); assert.equal(tries, 2); assert.equal(Object.values(state.matchday.reports)[0].quotes.length, 1);
});
test('last match: Boro facts never reach back past the missing seasons', () => {
  const run = s => execFileSync(process.execPath, ['--input-type=module', '-e', s], { env: { ...process.env, CLUB: 'boro' }, cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  const out = JSON.parse(run(`import { reportView } from './src/report.mjs'; const g = (us, them) => JSON.stringify(reportView({ matchday: {} }, { id: 'x', date: '2027-01-01T15:00:00Z', comp: 'Championship', us, them, home: true }, { results: [{ date: '2027-01-01T15:00:00Z', opponent: 'Preston', home: true, us, them, comp: 'Championship' }] }).facts); console.log('[' + g(9, 0) + ',' + g(4, 0) + ']')`));
  assert.ok(!out[0].some(t => /since/.test(t)), out[0].join()); assert.match(out[1].join(), /Boro’s biggest home league win since|^$/);
});
test('last match page: its own tab for both clubs, with the vote on it and no scores for people hiding them', async () => {
  const { readFileSync } = await import('node:fs'), html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /match:\['match','match','Next match'\],last:\['match','last','Last match'\]/); const at = html.indexOf('<section id="v-last"'), next = html.slice(html.indexOf('<section id="v-match"'), at), last = html.slice(at, html.indexOf('</section>', at));
  assert.ok(!/id="motm"/.test(next) && /id="motm"/.test(last)); assert.ok(!/off:\[[^\]]*'last'/.test(html)); assert.ok(!/href="#match"><span>Man of the match/.test(html)); assert.match(html, /if\(shut\)\{set\('lteams',''\)/);
});
test('the page never mixes two opponents, and the summary has the latest result', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), cut = (a, b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));
  const code = cut('const over=x=>', 'const today='), run = (D, now, hidden = null) => new Function('D', 'Date', 'US', 'lastM', 'hid', 'E', 'TZ', 'surn', code + ';return {ready:ready(),next:nextF()[0]?.id,line:resLine()}')(D, class extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }, { short: 'Boro' }, () => D.matchday.last, () => hidden, x => x, { timeZone: 'Europe/London' }, n => n.split(' ').slice(1).join(' ') || n);
  const a = { id: 'a', date: '2027-01-01T15:00:00Z' }, b = { id: 'b', date: '2027-01-09T12:15:00Z' }, last = { id: 'a', opponent: 'Preston North End', comp: 'Championship', date: a.date, us: 7, them: 1, report: { goals: { us: [{ name: 'Aidan Morris', at: [{ min: '16' }, { min: '35' }] }, { name: 'Sam Byram', at: [{ min: '48' }] }], them: [] } } }, at = t => Date.parse('2027-01-01T' + t + ':00Z');
  const D = { matchday: { next: a, fixtures: [a, b], last } };
  let r = run(D, at('17:20')); assert.deepEqual([r.ready, r.next], [true, 'a']); r = run(D, at('17:45')); assert.deepEqual([r.ready, r.next], [false, 'b']); // the details are still about the old opponent
  D.matchday.next = b; r = run(D, at('18:15')); assert.deepEqual([r.ready, r.next], [true, 'b']);
  assert.match(r.line, /Boro won 7–1 against Preston North End in the Championship on Friday\. Scorers: Morris \(2\), Byram\./); assert.equal(run(D, at('18:15'), last).line, ''); assert.equal(run(D, at('18:15') + 3 * 864e5).line, '');
  last.us = 0; last.them = 2; last.report = null; assert.match(run(D, at('18:15')).line, /Boro lost 2–0 to Preston North End in the Championship on Friday\.<span/); last.them = 0; assert.match(run(D, at('18:15')).line, /Boro drew 0–0 with Preston/);
});

test('last match: a man is not named after his team or outlet, and a round-up only gives what belongs to our match', async () => {
  assert.deepEqual(who('Report', "Sky Sports' Jamie Redknapp said: “They were excellent against the champions but today they were abysmal.”"), [['Jamie Redknapp', 'They were excellent against the champions but today they were abysmal.']]);
  assert.equal(who('Report', "Leeds' Daniel Farke said: “I am so proud of this brilliant performance from every single player.”")[0][0], 'Daniel Farke');
  const other = 'August Priske equalised in the 57th minute with his 11th goal of the season as the match swung.', mine = 'Sean Longstaff then curled in his first goal since the opening day of the season.', R = (title, url) => recordsFrom({ title, url, paras: [other, mine] }, 'Hull City', ['Sean Longstaff']).map(r => r.text);
  assert.deepEqual(R('Championship roundup: Leeds win again'), [mine]); assert.deepEqual(R('', 'https://x.test/championship-round-up-leeds'), [mine]); assert.equal(R('Leeds 5-0 Hull City').length, 2);
  // What was saved before is put right, without reading anything again.
  const date = '2026-12-29T19:30:00.000Z', q = (name, n) => ({ name, role: null, text: `Line number ${n} about the match that was played.`, score: 5, source: 'Sky Sports', url: 'https://x.test/' + n }), id = '2026-12-29-hull-city';
  const s = { book: {}, reports: [], matchday: { fixtures: [], last: { opponent: 'Hull City', home: false, date, comp: 'Premier League', us: 5, them: 0 }, reports: { [id]: { date, match: {}, final: true, seen: {}, quotes: [q("Sports' Jamie Redknapp", 1), q("Hull's Sam Smith", 2), q("Leeds' Daniel Farke", 3), q("Dara O'Shea", 4)], records: [{ text: other, url: 'https://x.test/championship-roundup-hull' }, { text: mine, url: 'https://x.test/report' }] } } } };
  await updateReport(s, [], { now: +new Date(date) + 864e5, f: async () => { throw new Error('offline'); } }); const r = s.matchday.reports[id];
  assert.deepEqual(r.quotes.map(k => [k.name, k.role]), [['Jamie Redknapp', null], ['Sam Smith', 'Hull City'], ['Daniel Farke', 'Leeds manager'], ["Dara O'Shea", null]]); assert.deepEqual(r.records.map(k => k.text), [mine]);
});
