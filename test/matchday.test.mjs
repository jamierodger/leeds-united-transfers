import test from 'node:test'; import assert from 'node:assert/strict';
import { parseFixtures, articleOf, readStatus, matchdayView, clubInfo, weighNews, updateMatchday } from '../src/matchday.mjs';
import { parseBrief, checkText, briefInput, applyChecks, checkPrompt, prompt } from '../src/brief.mjs';
import { aiWelcome } from '../src/feeds.mjs';
import { allowed } from '../worker/index.js';
const card = (ha, o, v, c, t, d) => `<div data-testid="fixture-card-slotted"><img alt="x"/><span>${ha === 'H' ? 'Home' : 'Away'}</span><span>${ha}</span><h5>${o}</h5><span>${v}</span><span>${c}</span><div><span>${t}</span> <!-- -->/<!-- --> <span>${d}</span></div></div>`;
test('fixtures: order, venue and UTC times', () => {
  const f = parseFixtures(card('H', 'Nottingham Forest', 'Elland Road, Leeds', 'Premier League', '14:00', '10th Apr 2027') + card('A', 'Aston Villa', 'Villa Park, Birmingham', 'Premier League', '12:30', '26th Dec 2026'));
  assert.deepEqual([f[0].opponent, f[0].home, f[0].date, f[0].comp], ['Aston Villa', false, '2026-12-26T12:30:00.000Z', 'Premier League']); assert.equal(f[1].home, true);
  assert.equal(clubInfo('Hull City').bbc, 'hull-city'); assert.equal(clubInfo('Tottenham Hotspur').wiki, 'Tottenham Hotspur F.C.');
});
test('team news: who is out, doubtful, suspended or returning', () => {
  const squad = ['Ethan Ampadu', 'Gabriel Gudmundsson', 'Anton Stach', 'Jean-Mattéo Bahoya', 'Noah Okafor', 'Brenden Aaronson', 'Daniel James', 'James Justin'];
  const r = Object.fromEntries(readStatus(['The boss will be without his suspended captain Ethan Ampadu and there are fresh question marks over three others.', 'The squad is already missing Brenden Aaronson following his foot surgery.', '"Gudmundsson has an adductor problem. He is still struggling. It doesn’t look too good for him."', '"Stach got a knock to his ribs and it doesn’t look too good that he is available."', '"Bahoya had groin problems. We hope to have him available."', '"Okafor had a groin problem."', '"Okafor joined team training for the first time. He could be in the squad."', 'Daniel James scored twice and was a joy to watch.'], squad).map(p => [p.name, p.status + (p.why ? ':' + p.why : '')]));
  assert.deepEqual(r, { 'Ethan Ampadu': 'suspended', 'Brenden Aaronson': 'out:foot', 'Gabriel Gudmundsson': 'doubt:adductor', 'Anton Stach': 'doubt:knock', 'Jean-Mattéo Bahoya': 'doubt:groin', 'Noah Okafor': 'back:groin' });
  const v = readStatus(articleOf('<p>Victor Lindel&ouml;f is nearing a return but won&rsquo;t be available for the Boxing Day game.</p><p>They will, however, continue to be without Amadou Onana and Leon Goretzka, while Jo&atilde;o Gomes is suspended.</p>').paras, ['Victor Lindelöf', 'Amadou Onana', 'Leon Goretzka', 'João Gomes', 'John McGinn']);
  assert.deepEqual(v.map(p => p.name + ' ' + p.status), ['Victor Lindelöf out', 'Amadou Onana out', 'Leon Goretzka out', 'João Gomes suspended']);
});
test('team news: the club beats other outlets, and old news drops off', () => {
  const now = Date.parse('2026-12-24T20:00:00Z'), r = (o, h, s) => ({ side: 'leeds', official: o, source: o ? 'Club' : 'Site', url: 'https://a.co', title: 't', date: new Date(now - h * 36e5).toISOString(), players: [{ name: 'A', status: s, why: null }] });
  const st = x => ({ matchday: { fixtures: [{ opponent: 'Aston Villa', date: '2026-12-26T12:30:00Z' }], read: x } });
  assert.equal(matchdayView(st({ a: r(true, 30, 'doubt'), b: r(false, 1, 'out') }), now).leeds.players[0].status, 'doubt'); assert.equal(matchdayView(st({ a: r(true, 400, 'out') }), now).leeds.players.length, 0);
});
test('AI summary: made-up names and numbers are thrown away', () => {
  const S = [{ id: 1, title: 'Lukas Nmecha wanted by Köln', source: 'Bild', url: 'https://a.co/1' }, { id: 2, title: 'Leeds fined £20,000', source: 'BBC', url: 'https://a.co/2' }, { id: 3, title: 'Farke contract talks', source: 'BBC', url: 'https://a.co/3' }];
  const b = parseBrief('```json\n' + JSON.stringify({ overall: 'Transfer talk leads the day.', points: [{ topic: 'Transfers', text: 'Reports say Köln want Lukas Nmecha. (1, 2) (ids: [1])' }, { topic: 'Transfers', text: 'Leeds could sell Nmecha to Bayern Munich.', ids: [1] }, { topic: 'Club', text: 'Leeds were fined £50,000.', ids: [2] }, { topic: 'Club', text: 'Contract talks with Farke are under way.', ids: [3, 99] }, { topic: 'Club', text: 'No source here.', ids: [42] }, { topic: 'Transfers', text: 'It is claimed Nmecha is wanted by Köln.', ids: [2] }] }) + '\n```', S);
  assert.deepEqual(b.points.map(p => p.from[0].url), ['https://a.co/1', 'https://a.co/3', 'https://a.co/1']); assert.equal(b.dropped.length, 3); assert.equal(b.points[0].text, 'Reports say Köln want Lukas Nmecha.'); assert.throws(() => parseBrief('sorry', S));
  assert.deepEqual(checkText('Leeds face Aston Villa at 12:30.', 'Aston Villa v Leeds, 12:30'), []);
});
test('AI route: only this repository’s main branch gets in', async () => {
  const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...await crypto.subtle.exportKey('jwk', publicKey), kid: 'k' }, enc = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'), now = Date.now(), get = async () => Response.json({ keys: [jwk] });
  const make = async (c = {}) => { const d = enc({ alg: 'RS256', kid: 'k' }) + '.' + enc({ iss: 'https://token.actions.githubusercontent.com', aud: 'leeds-tracker', repository: 'jamierodger/leeds-united-transfers', ref: 'refs/heads/main', exp: now / 1000 + 300, nbf: now / 1000 - 5, ...c }); return d + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(d))).toString('base64url'); };
  assert.equal(await allowed(await make(), get, now), true); for (const c of [{ repository: 'someone/else' }, { ref: 'refs/heads/x' }, { exp: now / 1000 - 1 }, { aud: 'x' }]) assert.equal(await allowed(await make(c), get, now), false);
  assert.equal(await allowed((await make()).slice(0, -6) + 'AAAAAA', get, now), false); assert.equal(await allowed('', get, now), false);
});

test('other outlets: a list of names is not a list of absences', () => {
  const squad = ['Ethan Ampadu', 'Daniel James', 'Dominic Calvert-Lewin', 'Harry Wilson', 'Jayden Bogle'];
  const t = ['Daniel James could replace the suspended Ethan Ampadu, with Harry Wilson and Dominic Calvert-Lewin also in attack.', 'Jayden Bogle has caused teams problems all season and will want to return to form.'];
  assert.deepEqual(readStatus(t, squad, false).map(p => p.name + ' ' + p.status), ['Ethan Ampadu suspended']); assert.deepEqual(readStatus(t, squad, true).map(p => p.name + ' ' + p.status), ['Ethan Ampadu suspended']);
});
test('sites that turn AI away are respected', () => {
  assert.equal(aiWelcome('User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nUser-agent: CCBot\nDisallow: /'), false); assert.equal(aiWelcome('User-agent: *\nDisallow: /admin'), true); assert.equal(aiWelcome('User-agent: GPTBot\nDisallow: /private\nUser-agent: X\nDisallow: /'), true);
});

test('AI summary: no opinion pieces, no match opponents as buyers, and a second check', () => {
  const now = Date.parse('2026-12-25T20:00:00Z'), rep = (title, url) => ({ title, url, source: 'MOT Leeds News', date: '2026-12-25T19:00:00Z' });
  const gruev = { name: 'Ilia Gruev', dir: 'out', clubs: ['Aston Villa'], firm: [], cred: { label: 'Credible', why: [] }, reports: [rep('Verdict: Leeds ace to force contract talks with another display vs Aston Villa', 'https://a.co/v'), rep('Gruev free to talk to clubs abroad in January before Aston Villa trip', 'https://a.co/g')] };
  const S = briefInput({ news: [], players: [gruev] }, now); assert.deepEqual(S.map(s => s.url), ['https://a.co/g']); assert.match(S[0].about, /do not name one/); assert.match(prompt(S, ['Aston Villa'])[1].content, /about a match/);
  const both = [...S, { id: 2, title: 'Farke contract latest', source: 'BBC', url: 'https://a.co/f' }];
  const b = parseBrief(JSON.stringify({ points: [{ topic: 'Transfers', text: 'Reports indicate Ilia Gruev may leave Leeds United for Aston Villa.', ids: [1] }, { topic: 'Transfers', text: 'Ilia Gruev can talk to clubs abroad in January.', ids: [1] }, { topic: 'Manager', text: 'There is a Farke contract update.', ids: [2] }] }), both, ['Aston Villa']);
  assert.deepEqual(b.points.map(p => p.text), ['Ilia Gruev can talk to clubs abroad in January.', 'There is a Farke contract update.']); assert.match(b.dropped[0], /match opponent/);
  const c = applyChecks('{"checks":[{"point":1,"ok":true},{"point":2,"ok":false,"why":"guessed"}]}', b.points); assert.equal(c.points.length, 1); assert.match(c.failed[0], /guessed/); assert.throws(() => applyChecks('{"checks":[{"point":1,"ok":true}]}', b.points)); assert.match(checkPrompt(b.points)[1].content, /Point 2/);
});
test('team news: lists, stand-ins and players back from a ban', async () => {
  const { readStatus } = await import('../src/matchday.mjs'), hull = ['Lewie Coyle', 'Matt Targett', 'Elliot Stroud', 'Ryan Giles', 'Jens Hjerto-Dahl', 'Lucas Gourna-Douath', 'Brooke Norton-Cuffy', 'Nobel Mendy', 'John Egan'], leeds = ['Ethan Ampadu', 'Brenden Aaronson', 'Mateo Joseph', 'Sean Longstaff', 'Anton Stach', 'Gabriel Gudmundsson'];
  const go = (l, t) => Object.fromEntries(readStatus([t], l, false).map(p => [p.name.split(' ').at(-1), p.status]));
  assert.deepEqual(go(hull, 'With Lewie Coyle (concussion), Matt Targett (ankle) and Elliot Stroud (calf) still out and Ryan Giles (calf) a doubt, the hosts are short.'), { Coyle: 'out', Targett: 'out', Stroud: 'out', Giles: 'doubt' });
  assert.deepEqual(go(hull, 'Jens Hjerto-Dahl should replace the banned Lucas Gourna-Douath.'), { 'Gourna-Douath': 'suspended' });
  assert.deepEqual(go(hull, 'Lucas Gourna-Douath and Brooke Norton-Cuffy are definitely unavailable through suspension.'), { 'Gourna-Douath': 'suspended', 'Norton-Cuffy': 'suspended' });
  assert.deepEqual(go(hull, 'Nobel Mendy limped off with a suspected hamstring injury.'), { Mendy: 'doubt' });
  assert.deepEqual(go(leeds, 'Brenden Aaronson and Mateo Joseph are long-term absentees.'), { Aaronson: 'out', Joseph: 'out' });
  assert.deepEqual(go(['Harry Wilson', 'Daniel James'], 'Wilson Odobert is ruled out with a knee injury and James Maddison is doubtful with a knock.'), {}); assert.deepEqual(go(['Harry Wilson', 'Daniel James'], 'Leeds will be without Wilson, who has a knee injury.'), { Wilson: 'out' });
  assert.deepEqual(go(leeds, 'The boss said Gabi Gudmundsson is ruled out with a groin injury.'), { Gudmundsson: 'out' });
  assert.deepEqual(go(['Harry Wilson'], 'For Spurs, Callum Wilson is ruled out with a knee injury.'), {});
  assert.deepEqual(go(leeds, 'With Ethan Ampadu missing out through suspension, Sean Longstaff may drop deeper.'), { Ampadu: 'suspended' });
  assert.deepEqual(go(leeds, 'Sean Longstaff comes in for the suspended captain.'), {});
  assert.deepEqual(readStatus(['Ethan Ampadu will return from suspension on Tuesday.'], leeds, false), [{ name: 'Ethan Ampadu', status: 'back', why: 'suspension' }]);
  assert.deepEqual(readStatus(['Given the absences of Lewie Coyle (concussion), Matt Targett (ankle) and Elliot Stroud (calf), and with Ryan Giles a doubt with a thigh concern, Hull are short.'], hull, false).map(p => [p.name.split(' ')[1], p.status, p.why].join(' ')).sort(), ['Coyle out concussion', 'Giles doubt thigh', 'Stroud out calf', 'Targett out ankle']);
  assert.deepEqual(go(leeds, 'Sean Longstaff leads the side with the suspended captain watching on.'), {}); assert.deepEqual(go(leeds, 'The suspended Ethan Ampadu is missing.'), { Ampadu: 'suspended' });
  assert.deepEqual(go(leeds, 'Ethan Ampadu will miss Saturday before he returns from suspension.'), { Ampadu: 'suspended' });
  assert.deepEqual(readStatus(['Out: Brenden Aaronson (ankle), Mateo Joseph (knee)', 'Doubtful: Anton Stach (rib)'], leeds, false).map(p => p.name + p.status + p.why), ['Brenden Aaronsonoutankle', 'Mateo Josephoutknee', 'Anton Stachdoubtrib']);
});
test('team news: a served ban ends, and anyone in the last matchday squad is fit', () => {
  const now = Date.parse('2026-12-28T09:00:00Z'), r = (d, source, players, official = false) => ({ side: 'leeds', source, official, url: 'https://a.co/' + d, title: 't', date: d, players }), P = (name, status, why = null, x = {}) => ({ name, status, why, ...x });
  const state = read => ({ matchday: { last: { opponent: 'Aston Villa', date: '2026-12-26T12:30:00.000Z' }, sheets: { v: { date: '2026-12-26T12:30:00.000Z', us: { xi: [], subs: [{ name: 'Noah Okafor' }] } } }, read: Object.fromEntries(read.map((x, i) => [i, x])) } });
  const get = read => weighNews(state(read), 'leeds', 'Leeds United', now).players, club = r('2026-12-23T12:00:00.000Z', 'Leeds United (official)', [P('Ethan Ampadu', 'suspended'), P('Noah Okafor', 'doubt', 'groin'), P('Anton Stach', 'doubt', 'knock')], true);
  assert.deepEqual(get([club]).map(p => [p.name, p.status, p.missed]), [['Anton Stach', 'doubt', true]]);
  assert.equal(get([r('2026-12-23T12:00:00.000Z', 'BBC Sport', [P('Ethan Ampadu', 'suspended', null, { games: 3 })])])[0].status, 'suspended'); // three-match ban
  assert.equal(get([club, r('2026-12-27T12:00:00.000Z', 'BBC Sport', [P('Anton Stach', 'out', 'rib')]), r('2026-12-28T08:00:00.000Z', 'Sky Sports', [P('Anton Stach', 'out')])])[0].status, 'out'); // newer reports agree
  assert.equal(get([club, ...['25', '26', '27'].map(d => r(`2026-12-${d}T12:00:00.000Z`, 'Sports Mole', [P('Anton Stach', 'out', 'rib')]))])[0].status, 'doubt'); // one outlet repeating itself does not outvote the club
  assert.equal(get([r('2026-12-28T08:00:00.000Z', 'Some Blog', [P('Ao Tanaka', 'out')])]).length, 0); // one weak outlet is not enough
});

test('team news: the last opponent never shows as the next one', async () => {
  const now = Date.parse('2026-12-30T18:00:00Z'), P = (name, status) => ({ name, status, why: null }), next = { opponent: 'Everton', home: true, date: '2027-01-01T20:00:00.000Z' };
  const rd = (team, url, players, x = {}) => ({ at: now - 36e5, side: 'them', ...(team && { team }), source: 'Sky Sports', url, title: 't', date: '2026-12-29T12:00:00.000Z', players, ...x });
  const make = read => ({ book: {}, reports: [], matchday: { rules: 12, fixtures: [next], next: next.date + 'Everton', squadOf: 'Everton', squad: ['Christian Nørgaard', 'Jack Grealish', 'Michael Keane'], last: { opponent: 'Hull City', date: '2026-12-29T19:30:00.000Z' }, read } });
  const names = s => matchdayView(s, now).them.players.map(p => p.name);
  assert.deepEqual(names(make({ a: rd('Hull City', 'a', [P('Lewie Coyle', 'out')]), b: rd('Everton', 'b', [P('Christian Nørgaard', 'out')]) })), ['Christian Nørgaard']);
  assert.deepEqual(names(make({ a: rd('Hull City', 'a', [P('Michael Keane', 'out')]) })), []); // same name, but a report about the other club
  assert.deepEqual(names(make({ a: rd('Everton', 'a', [P('Lewie Coyle', 'out')]) })), []); // wrongly labelled: the squad list still stops him
  const s = make({ a: rd('Hull City', 'a', [P('Lewie Coyle', 'out')]) }); s.matchday.squadOf = 'Hull City'; s.matchday.squad = ['Lewie Coyle']; assert.deepEqual(names(s), []); // the new squad could not be read yet: empty, never the old club
  // Reports saved before they carried a club's name are sorted out on the next run.
  const old = make({ 'them|a': rd(null, 'a', [P('Lewie Coyle', 'out'), P('Ryan Giles', 'out')]), 'them|b': rd(null, 'b', [P('Christian Nørgaard', 'out')]), 'them|c': { at: now, players: [] } });
  await updateMatchday(old, [], { now, f: async () => { throw new Error('offline'); } }); assert.deepEqual(Object.keys(old.matchday.read), ['them:Everton|b']); assert.deepEqual(names(old), ['Christian Nørgaard']);
});
test('team news: a Leeds player named in any matchday squad since the report is no longer a doubt', () => {
  const sheet = (date, subs) => ({ date, us: { xi: [], subs: subs.map(name => ({ name })) } }), now = Date.parse('2026-12-30T18:00:00Z');
  const s = { league: { names: { LEE: 'Leeds United', AVL: 'Aston Villa' }, played: { AVL_LEE: '2026-12-26T12:30:00.000Z' } }, matchday: { last: { opponent: 'Hull City', date: '2026-12-29T19:30:00.000Z' }, sheets: { v: sheet('2026-12-26T12:30:00.000Z', ['Jean-Mattéo Bahoya']), h: sheet('2026-12-29T19:30:00.000Z', []) }, read: { a: { side: 'leeds', official: true, source: 'Leeds United (official)', url: 'u', title: 't', date: '2026-12-23T12:00:00.000Z', players: [{ name: 'Jean-Mattéo Bahoya', status: 'doubt', why: 'groin' }, { name: 'Brenden Aaronson', status: 'out', why: 'foot' }] } } } };
  assert.deepEqual(weighNews(s, 'leeds', 'Leeds United', now).players.map(p => p.name), ['Brenden Aaronson']);
});
