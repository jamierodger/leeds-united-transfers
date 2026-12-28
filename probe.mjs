import { readFileSync, writeFileSync } from 'node:fs';
import { sources, aboutLeeds, setBook } from './src/extract.mjs'; import { readFeed } from './src/feeds.mjs';
import { updateMatchday, matchdayView } from './src/matchday.mjs'; import { updateSheets } from './src/teams.mjs'; import { addDetails } from './src/details.mjs'; import { leagueView } from './src/league.mjs';
const P = (...a) => console.log('P| ' + a.join(' ')), s = JSON.parse(readFileSync('data/state.json')), now = Date.now(), log = m => P(m); setBook(s.book);
const items = []; for (const q of sources.feeds) try { const l = await readFeed(q); items.push(...l.filter(i => aboutLeeds(i, q)).map(i => ({ ...i, source: q.name }))); } catch (e) { P('feed', q.name, e.message); }
await updateMatchday(s, items, { now, log }); await updateSheets(s, { now, log });
const L = leagueView(s, now), md = addDetails(s, matchdayView(s, now), L, now);
for (const k in s.matchday.read) { const r = s.matchday.read[k]; if (r.players.length) P('READ', r.side, r.source, r.date.slice(0, 16), r.title.slice(0, 80), JSON.stringify(r.players)); }
for (const w of ['leeds', 'them']) for (const p of md[w].players) P('NEWS', w, JSON.stringify(p));
writeFileSync('md.json', JSON.stringify(md)); P('SHEET', md.last.sheet.by.join()); P('FIXTURES', md.fixtures.length, md.fixtures.at(-1).date); P('MD', Buffer.from(JSON.stringify(md)).toString('base64'));

import { readPage } from './src/feeds.mjs'; import { articleOf } from './src/matchday.mjs';
try { const a = articleOf(await readPage('https://www.sportsmole.co.uk/football/aston-villa/news/aston-villa-leeds-starting-lineups-confirmed-how-have-emery-farke-replaced-suspended-duo_611831.html')); for (const l of a.paras.join(' ').split(/(?<=[.!?])\s+/)) { const i = l.search(/Longstaff/); if (i >= 0) P('WHYLONG', l.length, l.slice(Math.max(0, i - 90), i + 90)); } } catch (e) { P('WHYLONG', e.message); }
