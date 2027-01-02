// Does the app read a story properly, or fall for the headline? The stories here are made up, but each copies a trick seen in real ones.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import { sources, squad, setBook, norm, aboutClub as aboutLeeds, isTransferStory, setHonesty, reliability } from '../src/extract.mjs';
import { credit, shutDown, leaving, isSpeaker } from '../src/claims.mjs';
import { readStory } from '../src/read.mjs';
import { train, topicOf, topicFor, lessons, setLessons } from '../src/topics.mjs';
import { parseReader, applyReader, applyCorrections, applyLessons, secondRead } from '../src/reader.mjs';
import { credibility, build } from '../src/score.mjs'; import { run } from '../src/collect.mjs';
import { updateSquad } from '../src/squad.mjs'; import { mendLoans } from '../src/season.mjs'; import { readSitemap } from '../src/feeds.mjs';
const src = id => sources.feeds.find(s => s.id === id), mot = src('mot'), book = Object.fromEntries([['Jaka Bijol'], ['Ethan Ampadu'], ['Lukas Nmecha'], ['James Trafford'], ['Ilia Gruev'], ['Dominic Calvert-Lewin']].map(([name]) => [norm(name), { name, status: 'here' }]));
const read = async (title, slug, body, more = {}) => { setBook(structuredClone(book)); const state = { players: {}, book }, wiki = async n => /Gloukh|Sanusi|Page|Nmecha|Bijol|Ampadu|Trafford|Gruev|Yamal/.test(n) ? { id: (state.players[norm(n).replace(/ /g, '-')] ??= { name: n, club: /Gloukh/.test(n) ? 'Ajax' : /Sanusi/.test(n) ? 'FC Porto' : null }, norm(n).replace(/ /g, '-')) } : null;
  return readStory({ title, url: 'https://motleedsnews.com/transfers/' + slug, desc: '', body, tags: [], date: new Date('2026-12-27'), ...more }, more.src || mot, { state, wiki }); };
test('headline says a big bid could tempt Leeds, the story says they will not sell', async () => {
  const r = await read('Leeds sources share how ‘enormous bid’ could tempt sale of 2025 arrival - report', 'what-sources-said-as-bid-update-drops-on-jaka-bijol', 'Jaka Bijol has been linked with an exit from Leeds. The Athletic claims that the Whites have no interest in sanctioning a sale. It would take a huge offer to change that.');
  assert.deepEqual([r.players[0].id, r.players[0].denied, r.origin, r.misleading], ['jaka-bijol', true, 'The Athletic', true]); assert.match(r.note, /about Jaka Bijol.*no plan/);
});
test('being named in a story is not the same as reporting it', async () => {
  const r = await read('Leeds have green light to open talks for new signing - report', 'leeds-prepare-move-for-louis-page', 'Leeds are preparing a move for Leicester teenager Louis Page. According to Leicestershire Live, talks can open in January. Sky Sports pundit Jamie Carragher praised Leeds last week.');
  assert.equal(r.origin, 'Leicestershire Live');
  const it = { title: 'Leeds want a striker', desc: '', body: 'He was speaking on Sky Sports about Leeds and the player they want.' };
  assert.equal(credit(it, mot, []).origin, 'MOT Leeds News');
  assert.equal(credit({ title: 'Leeds want striker on loan - Sky Sports', desc: '', body: '' }, mot, []).origin, 'Sky Sports');
  assert.equal(credit({ title: 'x', desc: '', body: 'Leeds are in talks for Oscar Gloukh, according to journalist Jan Janssens.' }, mot, ['Leeds are in talks for Oscar Gloukh, according to journalist Jan Janssens.']).origin, 'Jan Janssens');
});
test('a teaser with no name: finds who it is about, not who he is compared with', async () => {
  const r = await read('Leeds sniff around attacker who only Yamal is outperforming - report', 'why-fans-should-be-excited-amid-oscar-gloukh-development', "Ajax's Oscar Gloukh is on the radar of Leeds. According to TEAMtalk, scouts have watched Gloukh. Only Lamine Yamal has more assists.");
  assert.deepEqual([r.players.map(p => p.id), r.players[0].dir, r.players[0].club, r.note], [['oscar-gloukh'], 'in', 'Ajax', 'This is about Oscar Gloukh']);
});
test('a headline about someone else does not make a link for one of ours', async () => {
  const r = await read("Exiled Alejandro Garnacho 'wants to leave', declares Villa boss as star man shines against Leeds", 'exiled-garnacho-wants-to-leave', 'Ilia Gruev scored an own goal for Leeds. Gruev was left out of the second half and will want to move on.', { url: 'https://d.co/sport/football/article-1/Ilia-Gruev-goal-Leeds-Villa-report.html' });
  assert.deepEqual(r.players, []);
});
test('sharing an agent with a star does not make the star a target', async () => {
  const r = await read('Leeds want midfielder who has same agent as Lamine Yamal - report', 'meet-target-oscar-gloukh-the-midfielder-with-the-same-agent-as-lamine-yamal', "Leeds want Ajax's Oscar Gloukh. He has the same agent as Lamine Yamal. Leeds sent scouts to watch Gloukh.");
  assert.deepEqual(r.players.map(p => p.id), ['oscar-gloukh']);
});
test('cover for a player, and talk of his new contract, are not him leaving', async () => {
  assert.deepEqual((await read("Leeds United's Ethan Ampadu problem might only be fixed by transfer", 'leeds-ethan-ampadu-problem', 'Leeds lack cover for Ethan Ampadu. They may sign a midfielder.')).players, []);
  const r = await read('Leeds open contract talks with Ilia Gruev', 'leeds-open-contract-talks-with-ilia-gruev', 'Leeds have opened talks over a new contract for Ilia Gruev.'); assert.deepEqual([r.players, r.about, r.category], [[], ['ilia-gruev'], 'Transfer talk']);
  assert.equal(leaving({ title: 'Köln want Lukas Nmecha' }, [], 'Lukas Nmecha'), false); assert.ok(leaving({ title: 'Köln keen on Lukas Nmecha' }, [], 'Lukas Nmecha'));
});
test('pundits chatting is not a report, and an extended contract ends a link', async () => {
  const r = await read('Ex-Leeds player shares what he knows about James Trafford exit clause', 'ex-leeds-player-on-james-trafford-exit-clause', 'Speaking on talkSPORT, the pundit said of James Trafford: "I think there is a clause for Man City to buy him back."'); assert.deepEqual([r.kind, r.origin], ['chat', 'MOT Leeds News']);
  assert.equal(shutDown({ title: 'x' }, ['Zaidu Sanusi has reached an agreement to extend his contract at Porto.'], 'in'), 'staying');
  assert.equal(shutDown({ title: 'x' }, ['He could stay if Leeds do not bid.'], 'in'), null); assert.equal(shutDown({ title: 'x' }, ['Neville denies he was unfair to Leeds.'], 'in'), null);
  const rep = (o, d, x = {}) => ({ origin: o, source: o, date: `2026-12-${d}T10:00:00Z`, stage: 'Interest', kind: 'report', ...x }), now = +new Date('2026-12-27');
  assert.equal(credibility([rep('Bild', 20), rep('Record', 22, { denied: true, why: 'staying' })], now).label, 'Looks over');
  assert.notEqual(credibility([rep('Record', 20, { denied: true, why: 'staying' }), rep('Sky Sports', 24)], now).label, 'Looks over'); // newer, stronger report reopens it
  assert.ok(credibility([rep('Sky Sports', 20)], now).score > credibility([rep('Sky Sports', 20)], now + 60 * 864e5).score);
});
test('general news feeds: only Leeds United, not the city, and no adverts', () => {
  const s = src('bbc-leeds'), i = (title, desc = '') => ({ title, desc, tags: ['Leeds'], url: 'https://b.co/1' });
  assert.equal(aboutLeeds(i('Man jailed after Leeds city centre crash'), s), false); assert.ok(aboutLeeds(i('Elland Road expansion approved'), s)); assert.equal(aboutLeeds(i('Watch Leeds United vs Hull for FREE: live streams and TV channels'), src('fourfourtwo')), false);
  for (const t of ['Simon Wood backs his side to bounce back from FA Cup exit', "Newcastle reunion and steward's enquiry at Anfield", 'Players carry on tradition in bid to help food bank', 'Harrison takes swipe at fans']) assert.equal(isTransferStory({ title: t, url: 'https://x.co/news/a' }), false, t);
});
test('topics: right at least three times in four on headlines it has not seen', () => {
  let ok = 0; const real = lessons.filter(l => !['Stadium', 'Ownership and money'].includes(l.topic)), K = 8;
  for (let k = 0; k < K; k++) { const using = train(lessons.filter((_, i) => i % K !== k)); lessons.forEach((l, i) => { if (i % K !== k || !real.includes(l)) return; const it = { title: l.title, url: 'https://x.co/a', desc: '', body: '', tags: [] }; if (topicOf(it, { transfer: isTransferStory(it), ours: true, using }).topic === l.topic) ok++; }); }
  assert.ok(ok / real.length > 0.75, `only ${Math.round(100 * ok / real.length)}%`);
});
test('kit news has its own topic, and look-alikes stay out', () => {
  const at = title => topicFor({ title, url: 'https://x.co/news/a', desc: '', body: '', tags: [] }).topic;
  for (const t of ['Adidas to make history at Leeds United with new leak revealed online', "Leaked: Adidas' plans for shock 27/28 Leeds United kit design emerge", 'Adidas set to make bold Leeds United decision for 27/28 away kit', 'Leeds United 27-28 Home Kit Info Leaked', 'Leeds United 27-28 Third Kit Colors Leaked - First-Ever Colorway', 'Leeds United unveil new away shirt', 'Leeds United third kit on sale now', 'Leeds United launch retro jersey']) assert.equal(at(t), 'Kits', t);
  for (const t of ['Leeds United announce new front of shirt sponsor', "Leeds United legend Ian Harte auctioning shirts from club's historic Champions League run", 'Leeds new signing given shirt number', 'Leeds United kit man retires after 30 years', "Leeds transfer kitty revealed", 'Leeds United women reveal new home kit photos at Under-21s game', 'Man Utd new away kit leaked', 'Leeds face Hull at home in new shirt numbers row']) assert.notEqual(at(t), 'Kits', t);
});
test('Footy Headlines: Leeds kits only, never a transfer link, updated in place, and kept', async () => {
  const t0 = Date.parse('2026-12-29T18:00Z'), home = 'https://www.footyheadlines.com/1041303232/leeds-united-27-28-home-kit-info-leaked.html', e = (t, u, d) => `<entry><title>${t}</title><link rel="alternate" href="${u}"/><published>${d}</published><summary>Worn by Leeds United too</summary></entry>`;
  const web = (...x) => async u => u.includes('footyheadlines.com/feeds') ? new Response(`<feed>${x.join('')}</feed>`) : new Response('', { status: u.includes('robots') ? 404 : 500 }), opts = { now: t0, log() {}, pause: 0 };
  const s = await run({}, { ...opts, f: web(e('Liverpool 27-28 Home Kit Leaked', 'https://www.footyheadlines.com/1/l.html', '2026-12-29T10:00:00Z'), e('Leeds United sign off new target colours', 'https://www.footyheadlines.com/2/a.html', '2026-12-29T09:00:00Z')) });
  assert.equal(s.reports.length, 4); assert.ok(s.reports.every(r => r.category === 'Kits' && !r.players.length && /Leeds/.test(r.title))); assert.equal(build(s, t0).players.length, 0);
  await run(s, { ...opts, f: web(e('Leeds United 27-28 Home Kit Leaked - Real Photos', home, '2026-12-29T17:00:00Z')) }); assert.equal(s.reports.length, 4);
  assert.deepEqual([s.reports.find(r => r.url === home).title, s.reports.find(r => r.url === home).date], ['Leeds United 27-28 Home Kit Leaked - Real Photos', '2026-12-29T17:00:00.000Z']);
  for (let i = 0; i < 200; i++) s.reports.push({ title: 'Match ' + i, url: 'https://x.co/' + i, source: 'Sky Sports', origin: 'Sky Sports', category: 'Matches', players: [], date: '2026-12-29T17:30:00.000Z' });
  const n = build(s, t0).news; assert.deepEqual([n.length, n.filter(x => x.category === 'Kits').length], [154, 4]);
});
test('it learns from your corrections, and they win', () => {
  const t = 'Whites duo serve breakfast at Beeston cafe', it = { title: t, url: 'https://x.co/a', desc: '', body: '', tags: [] }, state = { reports: [{ title: t, url: it.url, category: 'Matches', source: 'MOT Leeds News', players: [{ id: 'a' }] }], players: {} };
  applyCorrections(state, [{ url: it.url, title: t, topic: 'Fans and community', at: 'x' }], () => {}); assert.deepEqual([state.reports[0].category, state.reports[0].players], ['Fans and community', []]);
  setLessons(state.lessons); assert.equal(topicFor(it).topic, 'Fans and community'); setLessons([]);
  const n = state.lessons.length; applyCorrections(state, [{ url: it.url, title: t, topic: 'Nonsense', at: 'y' }], () => {}); assert.equal(state.lessons.length, n);
});
test('second reader: ignored without proof from the story, and can only tone down', async () => {
  const items = [{ id: 1, url: 'u1', title: 'Leeds eye deal', text: 'Köln like Lukas Nmecha but the club will not let him go this winter.' }];
  const say = (claim, proof) => parseReader(JSON.stringify({ items: [{ id: 1, topic: 'Transfer talk', player: 'Lukas Nmecha', move: 'leaving Leeds', claim, proof }] }), items).get('u1');
  assert.equal(say('denied', 'the club will not let him go').claim, 'denied'); assert.equal(say('denied', 'Leeds have rejected every offer made').claim, 'report');
  assert.equal(parseReader('{"items":[{"id":1,"player":"Lionel Messi","move":"joining Leeds"}]}', items).get('u1').player, null);
  const r = { url: 'u1', title: 'Leeds eye deal', source: 'MOT Leeds News', kind: 'report', category: 'Transfer talk', players: [{ id: 'n', stage: 'Interest' }] }, state = { reports: [r], players: { n: { name: 'Lukas Nmecha' } } };
  applyReader(state, r, say('denied', 'the club will not let him go')); assert.deepEqual([r.players[0].denied, r.misleading, state.honesty['MOT Leeds News'].bad], [true, true, 1]);
  const q = { ...r, ai: undefined, date: new Date().toISOString(), players: [] }; let sent = ''; // a site that turns AI away: headline only
  await secondRead({ reports: [{ ...q, unsure: true }], players: {} }, { ask: async m => (sent = m[1].content, '{"items":[]}'), texts: new Map([['u1', { it: { ai: false, desc: 'secret words', body: 'secret words' } }]]), log() {} }); assert.ok(!sent.includes('secret') && sent.includes('Leeds eye deal'));
});
test('a site whose headlines mislead loses points, but never more than ten', () => {
  const b = reliability('MOT Leeds News'); setHonesty({ 'MOT Leeds News': { n: 40, bad: 10 } }); assert.ok(reliability('MOT Leeds News') < b); setHonesty({ 'MOT Leeds News': { n: 40, bad: 40 } }); assert.ok(b - reliability('MOT Leeds News') <= 0.1001); setHonesty({});
});
test('missing from the squad page is not proof a player has left', () => {
  const now = Date.now(), state = { book: { 'mateo joseph': { name: 'Mateo Joseph', status: 'left', club: null, since: now, id: 'mateo-joseph' } }, players: { 'mateo-joseph': { name: 'Mateo Joseph', club: 'Leeds United' } }, reports: [], moves: [{ name: 'Mateo Joseph', type: 'left', club: null, date: new Date(now - 864e5).toISOString(), by: ['the official squad page'] }] };
  updateSquad(state, { page: null, wiki: null, now, log() {} }); assert.deepEqual([state.book['mateo joseph'].status, state.moves.length], ['here', 0]);
state.book['mateo joseph'].gone = now - 9 * 864e5; updateSquad(state, { page: ['Lukas Nmecha'], wiki: null, now, log() {} }); assert.equal(state.book['mateo joseph'].status, 'here');
});
test('the commentator talking about a move is not the player on the move', async () => {
  const r = await read("Bramley speculates on 'odd' Leeds exit idea", 'bramley-speculates-on-james-trafford-exit-at-leeds', 'Commentator Ted Bramley was asked if Leeds could lose their goalkeeper. Ted Bramley said Manchester City want James Trafford back from Leeds. Ted Bramley doubts Leeds would sell.');
  assert.deepEqual(r.players.map(p => p.id), ['james-trafford']);
  assert.ok(isSpeaker({ title: 'Leeds exit talk' }, 'Ted Bramley', ['The broadcaster Ted Bramley spoke.'])); assert.equal(isSpeaker({ title: 'Leeds want Ted Bramley' }, 'Ted Bramley', ['Striker Ted Bramley is wanted by Leeds, a reporter says.']), false);
  const link = id => ({ id, dir: 'out' }), state = { reports: [{ title: "Bramley speculates on 'odd' Leeds exit idea", url: 'https://x.co/a', category: 'Transfer talk', players: [link('ted-bramley'), link('james-trafford')] }, { title: 'Leeds want Bo Marsh', url: 'https://x.co/b', category: 'Transfer talk', players: [link('bo-marsh')] }], players: { 'ted-bramley': { name: 'Ted Bramley' }, 'james-trafford': { name: 'James Trafford', wiki: 'w' }, 'bo-marsh': { name: 'Bo Marsh' } } };
  applyLessons(state, () => {}); assert.deepEqual(state.reports.map(x => x.players.map(p => p.id)), [['james-trafford'], ['bo-marsh']]);
});
test('match reports, ratings and post-match words are Matches, whoever is named', () => {
  const at = title => topicFor({ title, url: 'https://x.co/news/a', desc: '', body: '', tags: [] });
  for (const t of ['Leeds United player ratings as Okafor gets a perfect ten', 'Burnley 1 Leeds United 3: Okafor shines on a wet night', 'Rival boss post-match interview after Leeds visit', 'Visiting boss in awe of Leeds after 4-0 hammering']) assert.deepEqual([at(t).topic, at(t).sure], ['Matches', true], t);
  assert.equal(at('Farke gives late updates on Okafor and Stach').topic, 'Injuries and team news'); assert.notEqual(at('Farke gives update on his contract').topic, 'Injuries and team news');
  assert.notEqual(at('Okafor opens up on daily life at Thorp Arch').topic, 'Women and academy'); // the men train there too
});
test('a site that mostly repeats others counts for less when it names nobody', () => {
  const it = { title: 'Leeds join race for winger', desc: '', body: '' }; assert.equal(credit(it, src('sports-mole'), []).vague, true); assert.equal(credit(it, src('sky'), []).vague, undefined);
  assert.deepEqual(credit({ ...it, title: 'Leeds want winger - Bild' }, src('sports-mole'), []), { origin: 'Bild' });
});
test('hand-sorted headlines mend stories already saved, but never undo the owner', () => {
  const l = lessons.find(x => x.topic === 'Matches'), r = x => ({ title: l.title, url: 'https://x.co/a', category: 'Players', unsure: true, players: [], ...x }), state = { reports: [r(), r({ fixed: 'x' }), r({ players: [{ id: 'a' }], category: 'Transfer talk' })], players: { a: { name: 'Al Best', wiki: 'w' } } };
  applyLessons(state, () => {}); assert.deepEqual(state.reports.map(x => x.category), ['Matches', 'Players', 'Transfer talk']);
});
test('a loan that has not run out is not a departure, and one wrongly marked as gone is put back', () => {
  const now = Date.parse('2027-01-01T12:00:00Z'), deal = until => ({ season: { deals: [{ name: 'Ann Example', type: 'loan-out', club: 'Port Vale', until }] } }), here = Array.from({ length: 15 }, (_, i) => ({ name: 'Player ' + 'abcdefghijklmno'[i], status: 'here' })), wiki = [...here, { name: 'Bo Sample', status: 'loan-out', club: 'Bury' }];
  const go = (until, e, moves = []) => updateSquad({ reports: [], players: {}, moves, book: { 'ann example': { name: 'Ann Example', since: now - 864e5, ...e } }, ...deal(until) }, { wiki, now });
  let s = go('30 June 2027', { status: 'loan-out', club: 'Port Vale', gap: now - 3 * 864e5 }); assert.deepEqual([s.book['ann example'].status, s.moves.length], ['loan-out', 0]);
  s = go('31 December 2026', { status: 'loan-out', club: 'Port Vale', gap: now - 3 * 864e5 }); assert.deepEqual([s.book['ann example'].status, s.moves.length], ['left', 1]); // the loan is over, so he may have gone
  s = go('30 June 2027', { status: 'left' }, [{ name: 'Ann Example', type: 'left', club: null, by: ['Wikipedia'], date: '2027-01-01T11:00:00Z' }]); assert.deepEqual([s.book['ann example'].status, s.book['ann example'].club, s.moves.length], ['loan-out', 'Port Vale', 0]);
  s = go('30 June 2027', { status: 'left' }, [{ name: 'Ann Example', type: 'left', club: 'Bury', by: ['BBC Sport', 'Sky Sports'], date: '2027-01-01T11:00:00Z' }]); assert.equal(s.book['ann example'].status, 'left'); // sold during his loan
});
test('AI summary: a thin one gets a second try, and a fixture is not news', async () => {
  const { writeBrief, parseBrief } = await import('../src/brief.mjs'), now = Date.now(), news = ['Alpha', 'Bravo', 'Carlo', 'Delta', 'Echo'].map((n, i) => ({ title: `Club agree ${n} plan`, url: 'https://a.co/' + n, source: 'BBC Sport', category: 'Ownership and money', date: new Date(now - i * 1e3).toISOString() })), point = (n, i) => ({ topic: 'Club', text: `The club agree the ${n} plan.`, ids: [i] });
  const run = async (answers, state = {}) => { const env = { ...process.env }; process.env.ACTIONS_ID_TOKEN_REQUEST_URL = 'https://t.co/?x'; process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN = 'made-up'; let asked = 0;
    try { await writeBrief(state, { news, players: [], squad: [] }, { now, log() {}, f: async (u, o) => { if (String(u).startsWith('https://t.co')) return Response.json({ value: 'x' }); asked++; return Response.json({ text: JSON.stringify(answers.shift()) }); } }); } finally { process.env = env; } return [state.brief?.points.length, asked]; };
  const ok = (...t) => ({ checks: t.map((x, i) => ({ point: i + 1, ok: x })) }), two = { points: [point('Alpha', 1), point('Bravo', 2)] }, three = { points: [...two.points, point('Carlo', 3)] };
  assert.deepEqual(await run([three, ok(true, true, true)]), [3, 2]); assert.deepEqual(await run([two, ok(true, false), three, ok(true, true, true)]), [3, 4]); assert.deepEqual(await run([two, ok(true, true), two, ok(true, false)]), [2, 4]); assert.deepEqual(await run([two, ok(true, true), {}]), [2, 3]);
  // What passed in either try is put together, and points from the last summary stay while their stories are still current.
  assert.deepEqual(await run([two, ok(true, false), { points: [point('Carlo', 3), point('Delta', 4)] }, ok(true, true)]), [3, 4]);
  const last = (n, ago = 1) => ({ brief: { at: new Date(now - ago * 36e5).toISOString(), points: [{ topic: 'Club', text: `The club agree the ${n} plan.`, from: [{ url: 'https://a.co/' + n }] }] } });
  assert.deepEqual(await run([two, ok(true, true)], last('Delta')), [3, 2]); assert.deepEqual(await run([two, ok(true, true), two, ok(true, true)], last('Alpha')), [2, 4]); // same story, so the new wording wins
  assert.deepEqual(await run([two, ok(true, true), two, ok(true, true)], last('Gone')), [2, 4]); assert.deepEqual(await run([two, ok(true, true), two, ok(true, true)], last('Delta', 30)), [2, 4]);
  const S = [{ id: 1, title: 'Programmes on sale for Everton clash', source: 'Club', url: 'https://a.co/p' }, { id: 2, title: 'Alpha plan agreed', source: 'BBC', url: 'https://a.co/a' }, { id: 3, title: 'Bravo plan agreed', source: 'BBC', url: 'https://a.co/b' }];
  const b = parseBrief(JSON.stringify({ points: [{ topic: 'Other', text: 'Leeds will host Everton.', ids: [1] }, { topic: 'Club', text: 'The Alpha plan is agreed.', ids: [2] }, { topic: 'Club', text: 'The Bravo plan is agreed.', ids: [3] }] }), S, ['Everton']); assert.equal(b.points.length, 2); assert.match(b.dropped[0], /only the fixture/);
});
const topicAt = title => topicFor({ title, url: 'https://x.co/news/a', desc: '', body: '', tags: [] });
test("the manager's own contract is about him, not a transfer, for both clubs", () => {
  for (const t of ['Farke signs fresh three-year deal', 'Three coaches stay on as Farke deal finally confirmed', 'Farke pens new Elland Road contract with a message for fans']) assert.deepEqual([topicAt(t).topic, topicAt(t).sure], ['Manager and staff', true], t);
  for (const t of ['Farke signs striker on loan', 'Okafor signs new Leeds contract']) assert.equal(topicAt(t).topic, 'Transfer talk', t);
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `const { topicFor } = await import('./src/topics.mjs'), at = title => topicFor({ title, url: 'https://x.co/news/a', desc: '', body: '', tags: [] }).topic;
    console.log(JSON.stringify(['Hellberg signs long-term Boro deal', 'Hellberg signs striker on loan', 'Ann Example Post Match Reaction | Hull', "Visiting boss's blunt verdict on defeat to Boro"].map(at)));`], { cwd: new URL('..', import.meta.url), env: { ...process.env, CLUB: 'boro' } });
  assert.deepEqual(JSON.parse(out), ['Manager and staff', 'Transfer talk', 'Matches', 'Matches']);
});
test('scorelines, goal clips and words after a game are Matches, and a predicted XI is team news', () => {
  for (const t of ['Leeds United 2 Hull City 0: Farke enjoys new contract in style', "Okafor doubles Leeds' lead with a header", 'Hull pull level before Okafor equalises for Leeds', 'Okafor on the team’s mentality after another win']) assert.deepEqual([topicAt(t).topic, topicAt(t).sure], ['Matches', true], t);
  assert.equal(topicAt('Leeds predicted XI v Hull with a bold verdict on the wingers').topic, 'Injuries and team news');
  assert.equal(topicAt('Leeds plan move for Hull winger after home defeat').topic, 'Transfer talk');
});
test('rumours and exploring options are transfer talk; loan form and best-ever signings are not', () => {
  const is = title => isTransferStory({ title, url: 'https://x.co/news/a' });
  for (const t of ['Leeds man laughs off Ajax rumours', 'Leeds defender exploring his options this winter']) assert.ok(is(t), t);
  for (const t of ['Old boss on Okafor’s loan success at Leeds', 'Is Okafor their best ever signing?']) assert.ok(!is(t), t);
  assert.ok(is('Leeds end loan spell early'));
});
test('a youngster out on loan is still ours, and a recall is not a move to the club he is at', async () => {
  const go = async (deals, title) => { setBook(structuredClone(book)); const state = { players: {}, book, season: { deals } }, wiki = async n => /Bo Sample/.test(n) ? { id: (state.players['bo-sample'] ??= { name: n, club: 'Port Vale', parent: null }, 'bo-sample') } : null;
    return (await readStory({ title, url: 'https://motleedsnews.com/transfers/bo-sample-port-vale-recall', desc: '', body: 'Leeds are set to recall Bo Sample from Port Vale. Bo Sample could leave on loan again.', tags: [], date: new Date('2027-01-01') }, mot, { state, wiki })).players.map(p => [p.id, p.dir, p.club]); };
  const loan = until => [{ name: 'Bo Sample', type: 'loan-out', club: 'Port Vale', until }], title = 'Leeds youngster Bo Sample set for Port Vale loan recall';
  assert.deepEqual(await go(loan('30 June 2027'), title), [['bo-sample', 'out', null]]);
  assert.notEqual((await go(loan('30 June 2026'), title))[0]?.[1], 'out');
});
test('"told to stay" does not sell a move, so it is not marked as misleading', async () => {
  const r = await read('Lukas Nmecha told to stay at Leeds amid Ajax links', 'lukas-nmecha-told-to-stay', 'Former striker Ted Bramley was speaking on a podcast about Lukas Nmecha. "I think Nmecha should be patient," Ted Bramley said. Ajax want Nmecha.');
  assert.deepEqual([r.players[0].id, !!r.misleading], ['lukas-nmecha', false]);
});
test('agreeing with a topic teaches the app too, but only the club whose story it is', () => {
  const c = { url: 'https://x.co/a', title: 'Duo open new cafe', topic: 'Players', at: 'x' }, ours = { reports: [{ title: c.title, url: c.url, category: 'Players', unsure: true, source: 'BBC Sport', players: [] }], players: {} }, theirs = { reports: [], players: {} };
  applyCorrections(ours, [c], () => {}); applyCorrections(theirs, [c], () => {});
  assert.deepEqual([ours.reports[0].category, ours.reports[0].unsure, ours.lessons.map(l => l.by), theirs.lessons ?? []], ['Players', undefined, ['owner'], []]);
});
test('a saved link that has our own loan player joining us is put right, and nobody else is touched', () => {
  const now = Date.parse('2027-01-02'), link = (id, club, x) => ({ id, dir: 'in', club, ...x }), state = { players: { bo: { name: 'Bo Sample' }, al: { name: 'Al Best' } }, season: { deals: [{ name: 'Bo Sample', type: 'loan-out', club: 'Port Vale', until: '30 June 2027' }] }, reports: [{ players: [link('bo', 'Port Vale'), link('al', 'Port Vale')] }] };
  mendLoans(state, now); assert.deepEqual(state.reports[0].players, [{ id: 'bo', dir: 'out', club: null }, link('al', 'Port Vale')]);
});
test('a page taken down does not make the club site look broken, but a real refusal still does, and says why', async () => {
  const now = Date.parse('2027-01-02T12:00Z'), map = mod => `<urlset><url><loc>https://x.co/en/news/gone-page</loc><lastmod>${mod}</lastmod></url></urlset>`, go = (status, mod = '2027-01-01T12:00:00Z') => readSitemap(map(mod), async () => new Response('', { status }), new Set(), now);
  const a = await go(404); assert.deepEqual([a.length, a[0].skip, aboutLeeds(a[0], { leedsOnly: true })], [1, true, false]); // set aside by the collector, so it is not asked for again
  assert.deepEqual(await go(404, '2027-01-02T11:00:00Z'), []); // just listed: look again next time
  assert.equal((await go(307))[0].skip, true); // redirects to nowhere
  const many = '<urlset>' + ['a', 'b', 'c'].map(x => `<url><loc>https://x.co/en/news/${x}-page</loc><lastmod>2027-01-01T12:00:00Z</lastmod></url>`).join('') + '</urlset>';
  await assert.rejects(readSitemap(many, async () => new Response('', { status: 307 }), new Set(), now), /307, 3 new/); // a refusal, not three dead pages
  await assert.rejects(go(403), /could not be read \(403, 1 new\)/);
});
