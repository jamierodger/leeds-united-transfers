import { readPage } from './src/feeds.mjs';
const P = (...a) => console.log('P| ' + a.join(' ')), get = async u => { try { return await readPage(u); } catch (e) { P('NO', u, e.message); return ''; } };
const raw = (h, w, b = 500, a = 700, max = 2) => { let i = -1, k = 0; while ((i = h.indexOf(w, i + 1)) >= 0 && k++ < max) P('  @' + i, h.slice(Math.max(0, i - b), i + a).replace(/\s+/g, ' ')); };
let h = await get('https://www.leedsunited.com/en/matches/mens/aston-villa-fc-v-leeds-united-fc-premier-league-20261226');
P('MATCH PAGE', h.length, ['Zetterer', 'Okafor', 'Trafford', 'Bijol', 'Longstaff', 'Ampadu'].map(n => n + (h.split(n).length - 1)).join(' ')); raw(h, 'Zetterer', 400, 500, 2); raw(h, 'Okafor', 300, 500, 3);
P('match links', [...new Set([...h.matchAll(/href="([^"]*20261226[^"]*)"/g)].map(m => m[1]))].join(' '));
for (const t of ['line-ups', 'lineups', 'line-up', 'team']) { const q = await get('https://www.leedsunited.com/en/matches/mens/aston-villa-fc-v-leeds-united-fc-premier-league-20261226/' + t); if (q) P('sub', t, q.length, 'Zetterer' + (q.split('Zetterer').length - 1)); }
h = await get('https://www.leedsunited.com/en/news/full-time-report-as-leeds-united-lose-festive-fixture-at-aston-villa');
for (const m of h.matchAll(/<(p|li|h[234])(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) { const t = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); if (/^(?:Leeds United|United|Subs|Substitutes|Aston Villa|Unused|Referee|Leeds)\b.{0,12}:/i.test(t) || /\bSubs\b/.test(t)) P('REPORT', t.slice(0, 700)); }
h = await get('https://www.leedsunited.com/sitemaps/sitemap/0.xml'); const u = [...h.matchAll(/<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+))?/g)].filter(m => /2026-12-26|2026-12-19|2026-12-12/.test(m[2] || '')).map(m => m[1] + ' ' + m[2]); P('NEWS THAT DAY', u.slice(0, 40).join(' , '));
h = await get('https://www.skysports.com/football/aston-villa-vs-leeds-united/teams/5619626684301403232');
const s = h.indexOf('sdc-site-team-lineup'), body = h.slice(s - 200).replace(/\s+/g, ' '); const cls = {}; for (const m of body.matchAll(/class="([^"]*sdc-site-team-lineup[^"]*)"/g)) cls[m[1].trim()] = (cls[m[1].trim()] || 0) + 1; P('SKY CLASSES', JSON.stringify(cls));
P('SKY START', body.slice(0, 2600)); { const i = body.indexOf('Substitutes'); P('SKY SUBS', body.slice(i - 700, i + 900)); } { const i = body.lastIndexOf('Okafor'); P('SKY OKAFOR', body.slice(i - 500, i + 1500)); }
P('SKY WARMUP', [...new Set([...body.matchAll(/item-event-icon--([a-z-]+)/g)].map(m => m[1]))].join(' '));
h = await get('https://www.skysports.com/football/hull-city-vs-leeds-united/teams/5102089058151289232'); P('SKY HULL', h.length, h.split('sdc-site-team-lineup').length, (h.match(/(?:not (?:yet )?available|announced)[^<]{0,120}/i) || [''])[0]);
