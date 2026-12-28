import test from 'node:test'; import assert from 'node:assert/strict';
import { parseFeed, robotsAllows } from '../src/feeds.mjs';
import { clubFor, isContract, namesIn, isTransferStory, subjects, isOpinion, inSquad, squad, squadNo, doneDir, reliability } from '../src/extract.mjs';
import { topicFor } from '../src/topics.mjs';
const categorise = i => topicFor({ desc: '', body: '', tags: [], ...i }).topic;
import { parseInfobox, ageOn, wikiApi, lookupPages } from '../src/players.mjs';
import { credibility, heat, build } from '../src/score.mjs';
import { updateSquad, parseWikiSquad } from '../src/squad.mjs';
import { learnResults, spotOutlets, useFoundOutlets } from '../src/learn.mjs';
import { run } from '../src/collect.mjs';
const now = Date.parse('2026-12-24T20:00:00Z');
const item = (t, u, d, b, date = 'Wed, 23 Dec 2026 10:00:00 +0000') => `<item><title>${t}</title><link>${u}</link><pubDate>${date}</pubDate><description><![CDATA[${d}]]></description><content:encoded><![CDATA[${b}]]></content:encoded></item>`;
const rss = x => `<rss version="2.0"><channel>${x}</channel></rss>`;
const box = (dob, club, extra = '') => `{{Infobox football biography\n| birth_date = {{birth date and age|df=y|${dob}}}\n| position = [[Forward (association football)|Forward]]\n| currentclub = [[${club}]]\n| years1 = 2020–2023\n| clubs1 = [[Old Club]]\n| caps1 = 50\n| goals1 = 9\n| years2 = 2023–\n| clubs2 = [[${club}]]\n| caps2 = 41\n| goals2 = 7${extra}\n}}`;
const wiki = { 'Lukas Nmecha': box('1998|12|14', 'Leeds United F.C.|Leeds United'), 'Bilal El Khannouss': box('2004|5|10', 'VfB Stuttgart') };
const fake = feeds => async u => {
  if (u.includes('robots.txt')) return new Response('', { status: 404 });
  if (u.includes('wikipedia')) { if (!u.includes('gsrsearch')) return Response.json({ query: { pages: [] } }); const n = new URL(u).searchParams.get('gsrsearch').replace(' footballer', ''); const c = wiki[n]; return Response.json(c ? { query: { pages: [{ index: 1, title: n, revisions: [{ slots: { main: { content: c } } }] }] } } : {}); }
  const k = Object.keys(feeds).find(x => u.includes(x)); return k ? new Response(rss(feeds[k])) : new Response('', { status: 503 });
};
test('feed parsing decodes text and drops unsafe links', () => {
  const i = parseFeed(rss(item('Brighton &amp;amp; Hove', 'https://a.co/1', '<p>Hi</p>', '') + item('Bad', 'javascript:alert(1)', '', '')));
  assert.equal(i.length, 1); assert.equal(i[0].title, 'Brighton & Hove');
});
test('robots rules', () => { const t = 'User-agent: *\nDisallow: /rss/\nAllow: /rss/ok\nUser-agent: X\nDisallow: /'; assert.equal(robotsAllows(t, '/rss/a'), false); assert.equal(robotsAllows(t, '/rss/ok'), true); assert.equal(robotsAllows(t, '/b'), true); });
test('names and categories', () => {
  assert.deepEqual(namesIn('Leeds striker Lukas Nmecha is wanted by FC Koln'), ['Lukas Nmecha']);
  assert.equal(categorise({ title: 'Leeds owners 49ers seek investment', url: 'https://a.co/x' }), 'Ownership and money');
  assert.equal(categorise({ title: 'Council approves stadium expansion', url: 'https://a.co/x' }), 'Stadium');
});
test('infobox and age', () => {
  const b = parseInfobox(box('1998|12|14', 'Leeds United F.C.|Leeds United')); assert.deepEqual([b.dob, b.pos, b.club, b.stats.apps, b.stats.goals], ['1998-12-14', 'forward', 'Leeds United', 41, 7]);
  assert.equal(ageOn('1998-12-14', now), 28); assert.equal(ageOn('1998-12-25', now), 27);
});
test('whole run: direction, club, origin, denial, no duplicates', async () => {
  const f = fake({
    sportwitness: item('Player keen on leaving Leeds United', 'https://s.co/nmecha', 'Bild report that Lukas Nmecha wants to leave.', 'FC Köln want to sign Lukas Nmecha on loan. Nmecha is keen on the move to Köln.'),
    motleeds: item("Leeds in talks to sign 'Unbelievable' forward", 'https://m.co/transfers/leeds-united-in-bilal-el-khannouss-talks', '', 'Leeds are in talks to sign Bilal El Khannouss from Stuttgart, says Football Insider. El Khannouss is a forward.') + item('49ers in stadium funding push', 'https://m.co/finance/x', '', 'Paul Someone said so.')
  });
  const s = await run({}, { f, now, log() {}, pause: 0 }), d = build(s, now), P = Object.fromEntries(d.players.map(p => [p.name, p]));
  assert.deepEqual([P['Lukas Nmecha'].dir, P['Lukas Nmecha'].clubs[0], P['Lukas Nmecha'].reports[0].origin], ['out', 'FC Köln', 'Bild']);
  assert.deepEqual([P['Bilal El Khannouss'].dir, P['Bilal El Khannouss'].clubs[0], P['Bilal El Khannouss'].stage, P['Bilal El Khannouss'].reports[0].origin], ['in', 'VfB Stuttgart', 'Talks', 'Football Insider']);
  assert.equal(d.players.length, 2); assert.equal(d.news[0].category, 'Stadium');
  assert.equal(d.sources.find(x => x.id === 'bbc').status, 'failed');
  await run(s, { f, now, log() {}, pause: 0 }); assert.equal(s.reports.length, 3);
});
const rep = (source, origin, ago, x = {}) => ({ source, origin, date: new Date(now - ago * 864e5).toISOString(), stage: 'Interest', ...x });
test('ten sites repeating one claim is still one source', () => {
  const one = credibility([rep('MOT Leeds News', 'Football Insider', 1)]).score, ten = credibility(Array.from({ length: 10 }, (_, i) => rep('Site' + i, 'Football Insider', 1))).score;
  assert.equal(one, ten);
  assert.ok(credibility([rep('BBC Sport', 'BBC Sport', 1), rep('Sky Sports', 'Sky Sports', 1)]).score > credibility([rep('BBC Sport', 'BBC Sport', 1)]).score);
  assert.ok(credibility([rep('Bild', 'Bild', 1, { denied: true })]).score < credibility([rep('Bild', 'Bild', 1)]).score);
});
test('trend', () => {
  assert.equal(heat([rep('a', 'a', 0.5)], now).trend, 'new'); assert.equal(heat([rep('a', 'a', 12)], now).trend, 'quiet');
  assert.equal(heat([rep('a', 'a', 8), rep('b', 'b', 0.2), rep('c', 'c', 1)], now).trend, 'hotter'); assert.equal(heat([rep('a', 'a', 7), rep('b', 'b', 8)], now).trend, 'colder');
});

test('official site: sitemap to confirmed signing, women and contract news kept apart', async () => {
  const N = 'https://www.leedsunited.com/en/news/', page = (t, d) => `<head><meta property="og:title" content="${t} | Leeds United"/><meta content="${d}" property="article:published_time"></head>`;
  const pages = { [N + 'el-khannouss']: page('Bilal El Khannouss joins Leeds United', '2026-12-23T09:00:00Z'), [N + 'nmecha']: page('Lukas Nmecha signs new contract', '2026-12-22T09:00:00Z'), [N + 'women-sign']: page('Leeds United Women sign Jane Example', '2026-12-22T09:00:00Z') };
  const map = '<urlset>' + [...Object.keys(pages), N + 'listing/club-news', 'https://www.leedsunited.com/en/elland-road'].map(u => `<url><loc>${u}</loc><lastmod>2026-12-23T10:00:00.000Z</lastmod></url>`).join('') + `<url><loc>${N}old</loc><lastmod>2025-01-01T00:00:00Z</lastmod></url></urlset>`;
  const base = fake({}); let reads = 0;
  const f = async u => u.endsWith('/0.xml') ? new Response(map) : pages[u] ? (reads++, new Response(pages[u])) : base(u);
  const s = await run({}, { f, now, log() {}, pause: 0 }), d = build(s, now), P = Object.fromEntries(d.players.map(p => [p.name, p]));
  assert.equal(P['Bilal El Khannouss'].cred.label, 'Confirmed'); assert.ok(!P['Lukas Nmecha']);
  assert.equal(d.players.length, 1); assert.ok(d.news.some(n => n.category === 'Women and academy'));
  await run(s, { f, now, log() {}, pause: 0 }); assert.equal(reads, 3);
});

test('shirt numbers only for the current squad', () => { updateSquad({ reports: [], players: {} }, { now }); assert.equal(squadNo('Lukas Nmecha'), 14); assert.equal(squadNo('Dan James'), 7); assert.equal(squadNo('Lucas Perri'), null); assert.equal(squadNo('Conor Gallagher'), null); });

const D = 864e5, here = () => squad.squad.filter(p => p.number).map(p => p.name), T = title => ({ title });
const deal = (id, origin, done, x = {}) => ({ origin, source: origin, date: new Date(now).toISOString(), players: [{ id, dir: done, done, stage: 'Reported done', ...x }] });
test('finished moves are told apart from talk', () => {
  const c = [['Wilfried Gnonto joins ACF Fiorentina on loan', 'Wilfried Gnonto', 'out'], ['Conor Gallagher joins Leeds United', 'Conor Gallagher', 'in'], ['Leeds sign Conor Gallagher from Tottenham', 'Conor Gallagher', 'in'], ['Leeds confirm departure of Daniel James', 'Daniel James', 'out'],
    ['Conor Gallagher set to join Leeds', 'Conor Gallagher', null], ['Could Conor Gallagher joins Leeds dream happen?', 'Conor Gallagher', null], ['Why Pontus Jansson left Leeds', 'Pontus Jansson', null], ['Lukas Nmecha signs new contract', 'Lukas Nmecha', null], ['Leeds sign Conor Gallagher', 'Daniel James', null]];
  for (const [t, n, want] of c) assert.equal(doneDir(T(t), n), want, t);
});
test('squad: trusted news beats a slow official page; one outlet is not enough', () => {
  const s = { reports: [], players: { 'conor-gallagher': { name: 'Conor Gallagher' }, 'daniel-james': { name: 'Daniel James' } } }, page = here();
  updateSquad(s, { page, now }); assert.equal(s.moves.length, 0);
  s.reports.push(deal('conor-gallagher', 'Sky Sports', 'in')); updateSquad(s, { page, now }); assert.ok(!inSquad('Conor Gallagher'));
  s.reports.push(deal('conor-gallagher', 'BBC Sport', 'in'), deal('daniel-james', 'Leeds United (official)', 'out', { club: 'Everton' })); updateSquad(s, { page, now });
  assert.ok(inSquad('Conor Gallagher') && !inSquad('Daniel James')); assert.deepEqual(s.moves.map(m => m.type).sort(), ['joined', 'left']);
  updateSquad(s, { page, now: now + D }); assert.ok(!inSquad('Daniel James')); assert.equal(s.moves.length, 2); // page still lists James
  s.reports = []; updateSquad(s, { page, now: now + 40 * D }); updateSquad(s, { page, now: now + 48 * D }); assert.ok(inSquad('Daniel James') && !inSquad('Conor Gallagher')); // never backed up, so undone
});
test('squad: page and Wikipedia changes', () => {
  const s = { reports: [], players: {} }, page = here(), wiki = [...squad.squad.map(p => ({ name: p.name, no: p.number, status: 'here' })), ...squad.onLoan.map(p => ({ name: p.name, club: p.club, status: 'loan-out' }))];
  updateSquad(s, { page, wiki, now }); updateSquad(s, { page, wiki, now: now + D }); assert.equal(s.moves.length, 0); assert.ok(inSquad('Mateo Joseph'));
  const p2 = page.filter(n => !['Ao Tanaka', 'Daniel James'].includes(n)).concat('New Signing'), w2 = wiki.filter(w => !['Daniel James', 'Largie Ramazani'].includes(w.name)).map(w => w.name === 'Ao Tanaka' ? { name: w.name, club: 'Celtic', status: 'loan-out' } : w).concat({ name: 'New Signing', no: 7, pos: 'MF', status: 'here' });
  updateSquad(s, { page: p2, wiki: w2, now: now + 2 * D }); assert.equal(squadNo('New Signing'), 7); assert.equal(s.book['ao tanaka'].club, 'Celtic'); assert.ok(inSquad('Daniel James')); assert.equal(squadNo('Daniel James'), null);
  updateSquad(s, { page: p2, wiki: w2, now: now + 4 * D }); assert.ok(!inSquad('Daniel James') && !inSquad('Largie Ramazani'));
  updateSquad(s, { page: null, wiki: null, now: now + 5 * D }); assert.ok(inSquad('Jayden Bogle'));
});
test('Wikipedia squad section', () => {
  const r = parseWikiSquad("==Players==\n===First-team squad===\n{{Fs start}}\n{{Fs player|no=1|nat=ENG|pos=GK|name=[[James Trafford]]}}\n{{Fs player|no=23|nat=FRA|pos=FW|name=[[Jean-Mattéo Bahoya]]|other=on loan from [[Eintracht Frankfurt]]}}\n===Out on loan===\n{{Fs player|no=29|nat=ITA|pos=FW|name=[[Wilfried Gnonto]]|other=at [[ACF Fiorentina|Fiorentina]] until 30 June 2027}}\n===Under-21s===\n{{Fs player|no=90|pos=GK|name=Someone Else}}");
  assert.equal(parseWikiSquad('===First-team squad===\n{{Fs player|no=1|pos=GK|name=[[A B]]}}\n===Captains===\ntext\n====Out on loan====\n{{Fs player|no=9|pos=FW|name=[[C D]]|other=at [[Torino FC|Torino]]}}').at(-1).club, 'Torino');
  assert.deepEqual(r.map(x => [x.name, x.no, x.status, x.club, x.loanFrom, x.until]), [['James Trafford', 1, 'here', null, null, null], ['Jean-Mattéo Bahoya', 23, 'here', null, 'Eintracht Frankfurt', null], ['Wilfried Gnonto', 29, 'loan-out', 'Fiorentina', null, '30 June 2027']]);
});
test('ratings learn from results, slowly and once per story', () => {
  const r = (id, origin, ago, stage = 'Interest') => ({ origin, source: origin, date: new Date(now - ago * D).toISOString(), players: [{ id, dir: 'in', stage }] });
  const s = { players: { a: { name: 'A Right' }, b: { name: 'B Wrong' } }, moves: [{ name: 'A Right', type: 'joined', date: new Date(now).toISOString() }], reports: [r('a', 'Bild', 5), r('b', 'Football Insider', 70, 'Deal agreed'), r('b', 'Marca', 70)] };
  learnResults(s, now); const up = reliability('Bild'); learnResults(s, now);
  assert.ok(up > 0.7 && up <= 0.85); assert.equal(reliability('Bild'), up); assert.ok(reliability('Football Insider') < 0.3); assert.ok(reliability('Marca') > 0.57); learnResults({ players: {}, reports: [] }, now);
});
test('new outlets are noticed, then used after repeat sightings', () => {
  const s = { players: {} }, it = d => ({ title: 'Leeds eye winger', desc: 'According to German outlet Rheinische Post, Leeds are keen. According to Daniel Farke, no.', body: '', date: new Date(now - d * D) });
  spotOutlets(s, it(0), now); spotOutlets(s, it(1), now); useFoundOutlets(s, now); assert.deepEqual(Object.keys(s.found), ['rheinische-post']); assert.ok(!s.found['rheinische-post'].active);
  spotOutlets(s, it(1), now); useFoundOutlets(s, now); assert.ok(s.found['rheinische-post'].active); useFoundOutlets({ found: {} }, now);
});
test('whole run: two trusted reports add a signing, and a moved feed is found', async () => {
  const X = item('Leeds sign Bilal El Khannouss from Stuttgart', 'https://x.co/1', '', 'Leeds have completed the signing of Bilal El Khannouss.', 'Thu, 24 Dec 2026 10:00:00 +0000');
  const base = fake({ 'skysports.com/rss': X }), f = async u => u === 'https://www.theguardian.com/football/leedsunited/rss' ? new Response('', { status: 404 }) : u === 'https://www.theguardian.com/football/leedsunited' ? new Response('<link rel="alternate" type="application/rss+xml" href="/new/rss">') : u === 'https://www.theguardian.com/new/rss' ? new Response(rss(X.replace('x.co/1', 'y.co/2'))) : base(u);
  const s = await run({}, { f, now, log() {}, pause: 0 }), d = build(s, now);
  assert.equal(d.moves[0].type, 'joined'); assert.deepEqual(d.moves[0].by.sort(), ['Sky Sports', 'The Guardian']); assert.ok(d.squad.some(p => p.name === 'Bilal El Khannouss')); assert.equal(d.players[0].done.type, 'joined'); assert.ok(s.feeds.guardian.endsWith('/new/rss'));
});

test('real headlines from 24 December: match talk is not transfer talk', () => {
  const M = 'https://motleedsnews.com/', no = [['View: Leeds regular will be treading on eggshells vs Aston Villa after recent scenes', M + 'match/why-sean-longstaff-will-be-treading-on-eggshells'], ['Nico Elvedi shares what he really thinks about Leeds fans', M + 'match/nico-elvedi-shares'], ['Joe Cole shares what puzzle Leeds star had to solve', M + 'injuries/why-dominic-calvert-lewin'],
    ['Calvert-Lewin grabs late winner to deny Ipswich', 'https://g.co/football/2026/dec/05/leeds-ipswich-premier-league-match-report'], ['Tarik Muharemovic: ‘Dad is at every Leeds game. I sometimes hear him shouting from the stands’', 'https://g.co/football/2026/nov/27/tarik-muharemovic-leeds-bosnia-dad-parents'], ['What Daniel Farke said on Leeds United injury news, Ilia Gruev and contract', 'https://l.co/sport/x-1']];
  const yes = [['Leeds attacker wanted on loan ASAP in January - report', M + 'transfers/lukas-nmecha-wanted'], ['Player keen on leaving Leeds United – Whites renewal makes loan easier', 'https://sportwitness.co.uk/player-keen'], ["'Emergency brake' can be pulled so player escapes Leeds United in January", 'https://sportwitness.co.uk/emergency-brake'], ['Player’s friend confirms interest from Leeds United, Qatar and Saudi Arabia', 'https://sportwitness.co.uk/players-friend'], ['Leeds United midfielder permitted to speak to rival clubs next week amid January transfer window', 'https://l.co/a']];
  for (const [title, url] of no) assert.equal(isTransferStory({ title, url }), false, title); for (const [title, url] of yes) assert.equal(isTransferStory({ title, url }), true, title);
  assert.equal(categorise({ title: 'Five players risk ban ahead of MKM Stadium clash', url: 'https://y.co/1' }), 'Injuries and team news');
  assert.ok(isOpinion({ title: 'Jones can only laugh at Neville’s tongue-in-cheek Man United transfer hint' }));
  assert.deepEqual(namesIn('Whereas Muharemovic was good. Should Nico Elvedi start?'), ['Nico Elvedi']);
});
test('the player named in the address beats others mentioned in the text', () => {
  const it = { title: 'Leeds attacker wanted on loan ASAP in January - report', url: 'https://m.co/transfers/lukas-nmecha-wanted-as-soon-as-possible', desc: '', tags: [], body: 'Lukas Nmecha could leave on loan. Dominic Calvert-Lewin has kept him out. Calvert-Lewin signed a deal. Calvert-Lewin again.' };
  assert.deepEqual(subjects(it).map(x => x.name), ['Lukas Nmecha']);
  assert.deepEqual(subjects({ ...it, title: 'New list reveal shows where Leeds are getting things right', url: 'https://m.co/transfers/leeds-uniteds-transfer-business-validated' }), []);
});
test('Wikipedia: waits when told to, and reads many pages at once', async () => {
  let n = 0; const waits = [], q = await wikiApi({}, async () => n++ ? Response.json({ query: { pages: [] } }) : new Response('', { status: 429, headers: { 'retry-after': '7' } }), async ms => waits.push(ms));
  assert.deepEqual([n, waits, q.pages.length], [2, [7000], 0]);
  const got = await lookupPages(['Harry Wilson (footballer)', 'Nobody'], async () => Response.json({ query: { redirects: [{ from: 'Harry Wilson (footballer)', to: 'Harry Wilson (footballer, born 1997)' }], pages: [{ title: 'Harry Wilson (footballer, born 1997)', revisions: [{ slots: { main: { content: box('1997|3|22', 'Leeds United F.C.|Leeds United') } } }] }, { title: 'Nobody', missing: true }] } }), now);
  assert.equal(got.get('Harry Wilson (footballer)').name, 'Harry Wilson'); assert.equal(got.has('Nobody'), false);
});

test('league record comes from the current club, not an old loan', () => {
  const b = parseInfobox("{{Infobox football biography\n| birth_date = {{birth date and age|df=y|1997|11|10}}\n| currentclub = [[Leeds United F.C.|Leeds United]]\n| clubs1 = [[Leeds United F.C.|Leeds United]]\n| caps1 = 130\n| goals1 = 20\n| clubs2 = → [[Fulham F.C.|Fulham]] (loan)\n| caps2 = 20\n| goals2 = 2\n}}"); assert.deepEqual([b.stats.club, b.stats.apps], ['Leeds United', 130]);
  assert.equal(parseInfobox('{{Infobox football biography\n| years1 = 2021–\n| clubs1 = [[Leeds United F.C.|Leeds United]]\n| caps1 = 131\n| goals1 = 29\n| years2 = 2022–2023\n| clubs2 = → [[Fulham]] (loan)\n| caps2 = 20\n}}').stats.apps, 131);
  assert.ok(isOpinion({ title: "Adam Pope: 'Mad' £120m Tottenham offer could make Leeds consider selling" })); assert.ok(!isOpinion({ title: 'Leeds attacker wanted on loan ASAP in January - report' }));
});
test('an unreadable loan section never removes loaned players', () => {
  const s = { reports: [], players: {} }, wiki = squad.squad.map(p => ({ name: p.name, no: p.number, status: 'here' }));
  for (const d of [0, 1, 3, 9]) updateSquad(s, { page: here(), wiki, now: now + d * D }); assert.ok(inSquad('Lucas Perri')); assert.equal(s.moves.length, 0);
});
test('contract stories are tagged, match reports and squad clichés are not', () => {
  const c = (title, url = 'https://a.co/x') => isContract({ title, url });
  for (const t of ['Beren Cross shares latest on Daniel Farke contract at Leeds', 'Leeds player free to talk to clubs abroad in January', 'Midfielder permitted to speak to rival clubs next week', 'Bogle signs new deal', 'Player keen on leaving Leeds United – Whites renewal makes loan easier']) assert.ok(c(t), t);
  assert.ok(c('Big update', 'https://m.co/next-manager/daniel-farke-contract-latest'));
  for (const t of ['Leeds punish 10-man Fulham to extend unbeaten home run', 'Leeds in talks to sign forward', 'Farke talks to the press']) assert.ok(!c(t), t);
});

test('a match opponent is not a buying club, and real links still count', () => {
  const o = { rivals: ['Aston Villa', 'Fulham'], own: true }, c = (title, near = [], x = o) => clubFor({ title }, near, x);
  assert.equal(c('Verdict: Leeds ace to force contract talks with another Stoichkov-like display vs Aston Villa', ['Ilia Gruev will hope to start when Leeds take on Villa on Boxing Day, with his future still open.', 'A big display at Villa Park could earn him a new deal and end talk of a move.']), null);
  assert.equal(c('Aston Villa want Ilia Gruev in January'), 'Aston Villa'); assert.equal(c('Gruev linked with a move to Aston Villa'), 'Aston Villa');
  assert.equal(c('Sheffield United eye another Leeds player to reunite with Phillips & Bamford - report'), 'Sheffield United'); assert.equal(c('Leeds beat Sunderland as James scores twice'), null);
  assert.equal(c('What Leeds United need to know about Ramazani deal', ['Burnley hold an option to buy Ramazani in the summer.']), 'Burnley');
});

test('nationality: the country he plays for, not where he was born', () => {
  const nat = (teams, lead) => parseInfobox(`{{Infobox football biography\n| birth_date = {{birth date and age|2003|1|1}}\n${teams.map((t, i) => `| national_team${i + 1} = ${t}`).join('\n')}\n}}\n'''A Player''' (born 1 January 2003) is ${lead} who plays for [[Leeds United]].`).nat;
  assert.equal(nat(['[[Slovenia national under-19 football team|Slovenia U19]]', '[[Bosnia and Herzegovina national football team|Bosnia and Herzegovina]]'], 'a [[Slovenians|Slovenian]] professional [[Association football|footballer]]'), 'Bosnian');
  assert.equal(nat(['[[England national under-21 football team|England U21]]'], 'an English professional footballer'), 'English');
  assert.equal(nat([], 'a Northern Irish professional footballer'), 'Northern Irish'); assert.equal(nat(['Norway U21'], 'a professional footballer'), 'Norwegian'); assert.equal(nat([], 'a professional footballer'), null);
});
