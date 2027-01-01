import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { updateVideos, videosView, isHighlights, isBBC, channelOf, secs, CONFIG } from '../src/videos.mjs';
const KO = '2026-12-29T19:30:00.000Z', at = h => Date.parse(KO) + h * 36e5, results = [{ date: KO, opponent: 'Hull City', home: false, us: 2, them: 1, comp: 'Premier League' }], html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const HULL = 'UC' + 'h'.repeat(22), S = CONFIG.sources, vid = n => n.padEnd(11, '_');
// A pretend YouTube. `up` is what has been uploaded.
const tube = up => { const calls = [], f = async (u, o) => { const x = new URL(u), p = x.pathname.split('/').pop(), q = x.searchParams; if (/wikidata/.test(u)) return Response.json({ entities: { Q1: { claims: { P2397: [{ rank: 'normal', mainsnak: { datavalue: { value: HULL } } }] } } } }); calls.push([p, u, o]); let items = [];
  if (p === 'channels') items = q.get('forHandle') === '@hullcityofficial' ? [{ id: HULL }] : [];
  if (p === 'playlistItems') items = up.filter(v => q.get('playlistId') === S.sky.playlist ? v.listed : 'UU' + v.ch.slice(2) === q.get('playlistId')).map(v => ({ snippet: { title: v.title, publishedAt: v.date, videoOwnerChannelId: v.ch }, contentDetails: { videoId: v.id, videoPublishedAt: v.date } }));
  if (p === 'search') items = up.filter(v => v.ch === q.get('channelId')).map(v => ({ id: { videoId: v.id }, snippet: { title: v.title, channelId: v.ch } }));
  if (p === 'videos') items = up.filter(v => !v.gone && q.get('id').split(',').includes(v.id)).map(v => ({ id: v.id, contentDetails: { duration: v.t, ...(v.only && { regionRestriction: { allowed: v.only } }) }, status: { embeddable: !v.noEmbed, privacyStatus: 'public' } }));
  return Response.json({ items }); }; return { f, calls }; };
const UP = [{ id: vid('sky'), ch: S.sky.channel, t: 'PT3M3S', date: '2026-12-29T21:50:00Z', title: 'Late drama! | Hull 1-2 Leeds | Premier League Highlights' }, { id: vid('nbc'), ch: S.nbc.channel, t: 'PT12M10S', date: '2026-12-29T23:00:00Z', only: ['US'], title: 'Hull City v. Leeds United | PREMIER LEAGUE HIGHLIGHTS | 12/29/2026' },
  { id: vid('club'), ch: S.club.channel, t: 'PT4M', date: '2026-12-29T22:00:00Z', title: 'Hull City 1-2 Leeds United | Premier League highlights' }, { id: vid('them'), ch: HULL, t: 'PT10M5S', date: '2026-12-30T10:00:00Z', title: 'EXTENDED HIGHLIGHTS | Hull City 1-2 Leeds United' }, { id: vid('themshort'), ch: HULL, t: 'PT2M', date: '2026-12-29T22:00:00Z', title: 'Hull City 1-2 Leeds highlights' }, { id: vid('short'), ch: S.club.channel, t: 'PT40S', date: '2026-12-29T21:40:00Z', title: 'Scenes! #shorts' }];
test('videos: finds the short and extended highlights on official channels, with a stand-in for each', async () => {
  const { f, calls } = tube(UP), s = {}; await updateVideos(s, results, { f, now: at(4), key: 'k3y' }); const v = videosView(s, results), m = v.matches[0];
  assert.deepEqual(m.short, [{ id: vid('sky'), by: 'Sky Sports', secs: 183 }, { id: vid('club'), by: 'Leeds United', secs: 240 }]); assert.deepEqual(m.long, [{ id: vid('nbc'), by: 'NBC Sports', secs: 730, uk: false }, { id: vid('them'), by: 'Hull City', secs: 605 }]); // a short club video never stands in for the extended one
  assert.deepEqual(v.club.map(x => x.id), [vid('club')]); // clips under a minute are left out
  assert.ok(calls.every(([, u, o]) => !u.includes('k3y') && o.headers['x-goog-api-key'] === 'k3y')); assert.ok(!JSON.stringify([s, v]).includes('k3y')); // the key never shows
  const n = calls.length; await updateVideos(s, results, { f, now: at(4.5), key: 'k3y' }); assert.deepEqual(calls.slice(n).map(c => c[0]), ['playlistItems']); // nothing left to find
});
test('videos: keeps looking while one is missing, but never often enough to use up the free allowance', async () => {
  const { f, calls } = tube([]), s = {}; let t = 0; for (; t < 24 * 60; t += 15) await updateVideos(s, results, { f, now: at(1.8) + t * 6e4, key: 'k' }); assert.ok(calls.filter(c => c[0] === 'search').length < 95, String(calls.filter(c => c[0] === 'search').length));
  await updateVideos(s, results, { ...tube(UP), now: at(30), key: 'k' }); assert.equal(videosView(s, results).matches[0].short[0].by, 'Sky Sports');
  const e = {}; await updateVideos(e, results, { f, now: at(1), key: 'k' }); assert.equal(videosView(e, results).matches.length, 0); // not while the match is still being played
});
test('videos: a video that is taken down or cannot be shown here is dropped, and a failure keeps the last list', async () => {
  const s = {}; await updateVideos(s, results, { ...tube(UP), now: at(4), key: 'k' }); await updateVideos(s, results, { f: async () => Response.json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, { status: 403 }), now: at(5), key: 'k' }); assert.equal(videosView(s, results).matches[0].short.length, 2);
  await updateVideos(s, results, { ...tube(UP.map(v => v.ch === S.sky.channel ? { ...v, gone: true } : v.ch === S.nbc.channel ? { ...v, noEmbed: true } : v)), now: at(30), key: 'k' }); const m = videosView(s, results).matches[0]; assert.deepEqual([m.short.map(x => x.by), m.long.length], [['Leeds United'], 1]);
  const o = {}; await updateVideos(o, results, { ...tube(UP.map(v => v.ch === HULL ? { ...v, noEmbed: true } : v)), now: at(4), key: 'k' }); const q = videosView(o, results).matches[0]; assert.deepEqual([q.out, q.long.map(x => x.by)], [[{ id: vid('them'), by: 'Hull City', secs: 605 }], ['NBC Sports']]); // a club that does not allow it in other apps gets a link
  await updateVideos(s, results, { ...tube([]), now: at(24 * 29), key: 'k' }); assert.equal(videosView(s, results).matches.length, 0);
});
test('videos: works from the hand-picked list when there is no key', async () => {
  const s = {}, r = [{ ...results[0], date: '2026-12-26T12:30:00.000Z', opponent: 'Aston Villa', us: 0, them: 2 }]; await updateVideos(s, r, { f: () => assert.fail('no calls without a key'), now: Date.parse('2026-12-28T12:00Z'), key: '' }); const m = videosView(s, r).matches[0]; assert.equal(m.long[0].by, 'NBC Sports'); assert.equal(m.short[0].by, 'Leeds United');
});
test('videos: only real first-team highlights of the right match', () => {
  const y = (t, o) => assert.ok(isHighlights(t, o), t), n = (t, o) => assert.ok(!isHighlights(t, o), t);
  y('Leeds v. Manchester City | HIGHLIGHTS', 'Man City'); n('Leeds v. Manchester City | HIGHLIGHTS', 'Man Utd'); y('Leeds v Tottenham highlights', 'Spurs'); y('Nottingham Forest v Leeds highlights', 'Nott’m Forest'); y('Brighton & Hove Albion v Leeds highlights', 'Brighton');
  n('Leeds United Women v Hull City highlights', 'Hull City'); n('U21 highlights: Hull City v Leeds', 'Hull City'); n('Hull City 1-2 Leeds | reaction and highlights', 'Hull City'); n('Hull v Everton highlights', 'Hull City'); assert.deepEqual([secs('PT1H2M3S'), secs('PT45S'), secs('')], [3723, 45, null]);
});
test('screens: rival names, red for out, compact for new people, and videos only after a yes', () => {
  const rv = /rivals:(\{.*?\})\},\nboro:/.exec(html)[1], RV = eval(`(${rv})`); assert.deepEqual(Object.keys(RV), ['mu', 'mc', 'ht', 'sw']); assert.ok(!Object.values(RV).some(v => /chelsea/i.test(v[0])));
  for (const [k, a] of Object.entries({ mu: ['Man Utd', 'Manchester United', 'Man United'], mc: ['Man City', 'Manchester City'], ht: ['Huddersfield'], sw: ['Sheffield Wednesday', 'Sheff Wed'] })) for (const x of a) assert.ok(RV[k][2].test(x), x); assert.ok(!Object.values(RV).some(v => ['Sheffield United', 'Leeds', 'Manchester City sign striker'].some(x => v[2].test(x))));
  assert.match(html, /\.st\.out,\.st\.suspended\{background:#b91c2c\}/); assert.match(html, /rivals:\[\],spoil:false,insta:false,video:false/); assert.match(html, /cards:localStorage\.getItem\(US\.saved\+'seen'\)\?'detailed':START/); assert.match(html, /START=screen\.width>=1100&&matchMedia\('\(hover:hover\) and \(pointer:fine\)'\)\.matches\?'detailed':'compact'/); assert.ok(!/<(?:iframe|script)[^>]*src="https:\/\/www\.youtube/.test(html)); assert.match(html, /youtube-nocookie/);
});

test('videos: the BBC link is only ever the match itself, not a fan or pundit clip', async () => {
  const V = { date: '2026-12-26T12:30:00.000Z', opponent: 'Aston Villa', home: false, us: 0, them: 2 }, b = (title, desc, date = '2026-12-26T22:37:00Z', url = 'https://www.bbc.co.uk/sport/football/videos/c65y1wwpkdyno?at_medium=RSS') => ({ title, desc, date: new Date(date), url });
  const real = b('Gruev howler condemns Leeds to defeat at Villa', 'Ilia Gruev’s calamitous own goal helps Aston Villa to a 2-0 win over Leeds United at Villa Park.'); assert.ok(isBBC(real, V));
  for (const x of [b("'Shocker' Gruev own goal summed up Leeds in Villa loss, says fan", "'Shocker' Ilia Gruev own goal summed up Leeds United, says fan"), b("'Never play blind passes' - 'Coach Dion' reacts", 'Dion Dublin believes the own goal for Leeds United against Aston Villa is a symptom of a win at all costs'),
    { ...real, url: 'https://www.bbc.co.uk/sport/football/articles/cx1' }, { ...real, date: new Date('2026-12-28T09:00Z') }]) assert.ok(!isBBC(x, V), x.title); assert.ok(!isBBC(real, { ...V, opponent: 'Hull City' }));
  const s = {}; await updateVideos(s, [V], { items: [real], now: Date.parse('2026-12-27T09:00Z'), key: '' }); assert.equal(videosView(s, [V]).matches[0].bbc, 'https://www.bbc.co.uk/sport/football/videos/c65y1wwpkdyno');
});
test('videos: an opponent’s official extended highlights are used, and NBC is marked as blocked in the UK', async () => {
  const C = { date: '2026-12-02T19:30:00.000Z', opponent: 'Man City', home: false, us: 0, them: 2 }, s = {}; await updateVideos(s, [C], { now: Date.parse('2026-12-04T09:00Z'), key: '' }); assert.deepEqual(videosView(s, [C]).matches[0].long, [{ id: '3W3EpuqvUyk', by: 'Man City' }]);
  assert.equal(CONFIG.sources.nbc.uk, false); assert.equal(await channelOf('Hull City', () => assert.fail('no Wikidata needed'), async (p, q) => [{ id: q.forHandle }]), '@hullcityofficial');
});
test('screens: a video window is never resized by the text size setting', () => { for (const [k, z] of [['small', '.9'], ['large', '1.15'], ['xl', '1.3']]) { assert.ok(html.includes(`[data-size=${k}] main{zoom:${z}}`)); assert.ok(html.includes(`[data-size=${k}] .ytf{zoom:calc(1/${z})`)); } });
test('videos: Sky’s own season playlist is used, but only Sky’s videos in it, and an old match is still filled in', async () => {
  const r = [{ ...results[0], date: '2026-12-12T15:00:00.000Z', opponent: 'Liverpool', us: 0, them: 0 }], day = '2026-12-12', v = { ch: S.sky.channel, t: 'PT3M', date: '2026-12-12T17:35:03Z', listed: true, title: 'Leeds hold Reds! | Liverpool 0-0 Leeds | Premier League Highlights' };
  const s = { videos: { matches: { [day]: { ids: {}, tried: { sky: Date.parse('2026-12-17T00:00Z') } } }, info: {}, club: [] } }; await updateVideos(s, r, { ...tube([{ ...v, id: vid('fake'), ch: HULL }, { ...v, id: vid('real') }]), now: Date.parse('2026-12-20T00:00Z'), key: 'k' }); assert.equal(videosView(s, r).matches[0].short[0].id, vid('real'));
});
test('screens: how the app looks is never shared between devices, and wide screens are filled', () => {
  const sy = /const SY=(\[[^\]]*\])/.exec(html)[1]; for (const k of ['size', 'theme', 'cards', 'tab']) assert.ok(!sy.includes(`'${k}'`), k); for (const k of ['min', 'mute', 'rivals', 'spoil']) assert.ok(sy.includes(`'${k}'`), k);
  assert.match(html, /filter\(\(\[k\]\)=>SY\.includes\(k\)\)/); assert.ok(!/max-width:1500px/.test(html));
});
test('news: changing topic holds the page still', () => { assert.match(html, /steady\(\$\('newslist'\),news\)/); assert.match(html, /el\.style\.minHeight='';draw\(\)/); });
test('videos: a club that posts a short and a long version has both, with the league’s own as a stand-in', async () => {
  const cfg = JSON.parse(readFileSync(new URL('../config/boro/videos.json', import.meta.url), 'utf8')); cfg.found = {}; const C = cfg.club.channel, E = cfg.sources.efl.channel, r = [{ ...results[0], us: 1, them: 0 }]; // told as a Leeds match, because these tests run as Leeds
  const t = tube([{ id: vid('long'), ch: C, t: 'PT12M33S', date: '2026-12-30T12:00:00Z', title: 'Extended Highlights | Leeds 1 Hull 0 | Matchday 24' }, { id: vid('brief'), ch: C, t: 'PT2M32S', date: '2026-12-29T23:00:00Z', title: 'Highlights | Leeds 1 Hull City 0 | Matchday 24' }, { id: vid('eflshort'), ch: E, t: 'PT2M', date: '2026-12-30T09:00:00Z', title: 'Leeds v Hull City highlights' }, { id: vid('efl'), ch: E, t: 'PT12M34S', date: '2026-12-30T08:00:00Z', title: 'THREE POINTS! | Leeds v Hull City Extended Highlights' }]);
  const s = {}; await updateVideos(s, r, { f: t.f, now: at(20), key: 'k', config: cfg }); const m = videosView(s, r, cfg).matches[0]; assert.deepEqual(m.short.map(x => x.id), [vid('brief')]); assert.deepEqual(m.long.map(x => [x.id, x.by]), [[vid('long'), 'Middlesbrough'], [vid('efl'), 'EFL']]); assert.ok(!t.calls.some(c => /wikidata/.test(c[1])));
  const h = {}; await updateVideos(h, r, { now: at(20), key: '', config: { ...cfg, found: { '2026-12-29': { club: vid('a'), ext: vid('b'), efl: vid('c') } } } }); const q = videosView(h, r, cfg).matches[0]; assert.deepEqual([q.short.length, q.long.length], [1, 2]);
});
