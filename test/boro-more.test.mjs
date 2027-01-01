// The EFL's referee page, news read from a page list, second feeds, and accounts named without a blue tick. Run as Boro, as each club is its own run.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process';
const boro = code => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: new URL('..', import.meta.url), env: { ...process.env, CLUB: 'boro' } }));
test('referee: read from the EFL page for the right match, home or away, in either form of the page', () => {
  const out = boro(String.raw`
    import { parseEfl, eflPages, updateDetails } from './src/details.mjs';
    const row = (m, r, b) => '<h5>' + m + ' (15:00)</h5>' + b + '<p>Referee: ' + r + '<br />Assistant Referees: Al Bee and Cee Dee<br />Fourth Official: Eff Gee</p>' + b;
    const page = b => row('Norwich City v Lincoln City', 'Anthony Backhouse', b) + row('Cardiff City v Middlesbrough', 'Oliver Langford', b) + row('Middlesbrough v Preston North End', 'Sunny Singh Gill', b);
    const date = '2027-01-16T15:00:00.000Z', url = '/news/2027/january/13/referee-appointments--15---21-january/', asked = [];
    const f = async u => { u = String(u); asked.push(u); return u.endsWith('/robots.txt') ? new Response('', { status: 404 }) : u.includes('live-football') ? new Response('x') : u.endsWith(url) ? new Response(page('\\n')) : u.endsWith('/news/') ? new Response('<a href="' + url + '">') : new Response('<loc>https://efl.com/news/2026/december/28/referee-appointments--old/</loc>'); };
    const names = { MID: 'Middlesbrough', CAR: 'Cardiff City', PNE: 'Preston North End' }, mk = () => ({ league: { names, fixtures: [] }, reports: [], tv: { at: Date.parse('2027-01-14'), list: [] }, matchday: { fixtures: [{ opponent: 'Cardiff City', home: false, date, comp: 'Championship' }] } });
    const s = mk(), now = Date.parse('2027-01-14T10:00:00Z'); await updateDetails(s, { f, now });
    const none = mk(); await updateDetails(none, { f: async u => String(u).endsWith('/robots.txt') ? new Response('', { status: 404 }) : new Response('nothing'), now }); let again = 0; await updateDetails(none, { f: async u => { if (/efl/.test(u)) again++; return new Response(''); }, now: now + 36e5 });
    console.log(JSON.stringify({ plain: parseEfl(page('\n')), data: parseEfl(page('\\n')), pages: eflPages('x ' + url + ' /news/2026/december/28/referee-appointments--old/ /news/2027/january/20/referee-appointments-later/', new Date(date)), ref: s.officials.referee, by: s.officials.by, none: none.officials.referee ?? null, again }));`);
  assert.deepEqual(out.plain, out.data); assert.deepEqual(out.plain[1], { home: 'Cardiff City', away: 'Middlesbrough', referee: 'Oliver Langford' }); assert.equal(out.plain.length, 3);
  assert.deepEqual(out.pages, ['https://www.efl.com/news/2027/january/13/referee-appointments--15---21-january/']); assert.equal(out.ref, 'Oliver Langford'); assert.equal(out.by, 'EFL'); assert.equal(out.none, null); assert.equal(out.again, 0);
});
test('news: the club\u2019s own stories, a news page with no feed, and nothing opened twice', () => {
  const out = boro(String.raw`
    import { readFeed } from './src/feeds.mjs'; import { config } from './src/club.mjs'; const S = Object.fromEntries(config('sources.json').feeds.map(s => [s.id, s]));
    const now = Date.parse('2027-01-01T20:00:00Z'), art = (t, d) => '<meta property="og:title" content="' + t + '">' + (d ? '<meta property="article:published_time" content="' + d + '">' : ''), opened = [];
    const map = '<urlset>' + [['news/2026/december/31/david-strelec-transfer-deal-agreed/', '2026-12-31'], ['news/2026/december/31/david-strelec-transfer-deal-agreed/', '2026-12-31'], ['news/2027/january/01/match-review/', '2027-01-01'], ['tickets/home', '2027-01-01'], ['news/2026/may/01/old/', '2026-05-01']].map(([u, d]) => '<url><loc>https://www.mfc.co.uk/' + u + '</loc><lastmod>' + d + '</lastmod></url>').join('') + '</urlset>';
    const f = async u => { u = String(u); if (u.endsWith('/robots.txt')) return new Response('', { status: 404 }); if (u.endsWith('sitemap.xml')) return new Response(map); if (u.endsWith('middlesbrough-news')) return new Response('{"url":"/football/news/13622323/lankshear-not-for-sale"} "/football/news/1/old-one" "/football/video/2/clip"'); opened.push(u); return new Response(art(u.includes('strelec') ? 'David Strelec Transfer Deal Agreed' : u.includes('lankshear') ? 'Boro insist Lankshear not for sale' : 'Match review', u.includes('mfc') ? '' : '2026-12-10T12:44:00Z')); };
    const club = await readFeed(S.official, f, { now }), sky = await readFeed(S.sky, f, { now, seen: new Set(['https://www.skysports.com/football/news/1/old-one']) });
    console.log(JSON.stringify({ club: club.map(i => [i.title, i.date]), sky: sky.map(i => [i.title, i.url]), opened, also: ['bbc', 'teesside-live'].every(k => S[k].also.length), ids: Object.keys(S).length === config('sources.json').feeds.length }));`);
  assert.deepEqual(out.club.map(x => x[0]).sort(), ['David Strelec Transfer Deal Agreed', 'Match review']); assert.equal(out.club.find(x => x[0] === 'Match review')[1], '2027-01-01T12:00:00.000Z'); assert.equal(out.sky.length, 1); assert.match(out.sky[0][1], /lankshear/); assert.equal(out.opened.length, 3); assert.ok(out.also && out.ids);
});
test('Instagram: an account with other evidence is used too, and every one is a real account name', () => {
  const out = boro(String.raw`import { config } from './src/club.mjs'; import { instagramFor } from './src/socials.mjs'; const l = config('instagram.json'), all = { ...l.players, ...Object.fromEntries(Object.entries(l.named).map(([n, x]) => [n, x[0]])) };
    console.log(JSON.stringify({ c: instagramFor({ name: 'Tommy Conway' }, {}), v: instagramFor({ name: 'Radek Vitek' }, {}), bad: Object.values(all).filter(h => !/^[a-z0-9_.]{1,30}$/i.test(h)), why: Object.values(l.named).every(x => x[1].length > 10), twice: Object.keys(l.players).filter(n => l.named[n]) }));`);
  assert.deepEqual(out, { c: 'tommyconway_', v: 'radekvitek_', bad: [], why: true, twice: [] });
});
test('the club\u2019s pages are all titled with its name, so the headline comes from the page\u2019s data or its address', () => {
  const out = boro(String.raw`import { parseArticle } from './src/feeds.mjs'; const u = 'https://www.mfc.co.uk/news/2026/december/31/', og = '<meta property="og:title" content="Middlesbrough FC">';
    console.log(JSON.stringify([parseArticle(og + '<script>{"name":"Home","title":"Kim Hellberg: Post-Match Reaction | Preston"}</script>', u + 'kim-hellberg--post-match-reaction---preston/').title, parseArticle(og, u + 'david-strelec-transfer-deal-agreed/').title, parseArticle(og, u + 'match-review--boro-7-preston-north-end-1/').title, parseArticle('<meta property="og:title" content="Boro sign a winger">', u + 'x/').title, parseArticle(og, u + 'x/').date]));`);
  assert.deepEqual(out, ['Kim Hellberg: Post-Match Reaction | Preston', 'David Strelec Transfer Deal Agreed', 'Match Review: Boro 7 Preston North End 1', 'Boro sign a winger', '2026-12-31T12:00:00.000Z']);
});
test('loose feeds need Boro in the headline, and a move for one of our players is read as one', () => {
  const out = boro(String.raw`import { aboutClub, isTransferStory } from './src/extract.mjs'; import { leaving } from './src/claims.mjs'; import { config } from './src/club.mjs'; const S = Object.fromEntries(config('sources.json').feeds.map(s => [s.id, s]));
    const it = t => ({ title: t, desc: 'A story that mentions Middlesbrough.', body: '', tags: ['Middlesbrough'], url: 'https://x.test/a' }), go = (t, n) => [isTransferStory(it(t)), leaving(it(t), [], n)];
    console.log(JSON.stringify({ about: [aboutClub(it('Financial Impact of Premier League Relegation Explained'), S.givemesport), aboutClub(it('Everton Plotting Move For Middlesbrough Star'), S.givemesport), aboutClub(it('Spygate: what happened next'), S.athletic)],
      a: go('Everton Plotting Move For Middlesbrough Star Will Lankshear', 'Will Lankshear'), b: go('Will Lankshear told to stay at Middlesbrough amid Arsenal, Tottenham links', 'Will Lankshear'), c: go('Middlesbrough plot move for winger as Will Lankshear shines', 'Will Lankshear'), d: isTransferStory(it('Hellberg makes a tactical move that beat Bolton')) }));`);
  assert.deepEqual(out, { about: [false, true, false], a: [true, true], b: [true, true], c: [true, false], d: false });
});
test('a player of ours on the move is not someone coming in, and a denial holds until someone as reliable says more', () => {
  const out = boro(String.raw`import { wantedByUs, aboutClub } from './src/extract.mjs'; import { shutDown } from './src/claims.mjs'; import { credibility } from './src/score.mjs'; import { parseArticle } from './src/feeds.mjs';
    const r = (source, day, o = {}) => ({ source, origin: o.origin ?? source, date: '2026-12-' + day + 'T12:00:00Z', kind: 'report', stage: 'Interest', ...o }), now = Date.parse('2027-01-01'), sky = r('Sky Sports', '10', { denied: true, why: 'not-for-sale' });
    console.log(JSON.stringify({ want: ['Everton plotting move for Middlesbrough star Lankshear', 'Middlesbrough striker target Smith', 'Smith is a target for Middlesbrough'].map(x => wantedByUs([x])), no: shutDown({ title: 'Middlesbrough unwilling to sell Will Lankshear in January' }, [], 'out'),
      held: credibility([sky, r('GiveMeSport', '11', { origin: 'Sky Sports' }), r('The Hard Tackle', '31')], now).score, back: credibility([sky, r('BBC Sport', '20')], now).score, skip: aboutClub(parseArticle('<title>Middlesbrough FC</title>', 'https://www.mfc.co.uk/news/2026/december/28/ticket/'), { clubOnly: true }) }));`);
  assert.deepEqual(out.want, [false, true, true]); assert.equal(out.no, 'no-plan'); assert.ok(out.held < 30, out.held); assert.ok(out.back > 60, out.back); assert.equal(out.skip, false);
});
