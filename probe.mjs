import { readPage, robotsAllows, UA } from './src/feeds.mjs';
const P = (...a) => console.log('P| ' + a.join(' '));
const strip = h => h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '|').replace(/&nbsp;/g, ' ').replace(/(\|\s*)+/g, '|');
const names = ['Trafford', 'Bogle', 'Longstaff', 'Okafor', 'Cresswell', 'Mills', 'Zetterer', 'Bijol'];
async function look(url, tag) {
  try { const h = await readPage(url); P('OK', tag, url, h.length, names.map(n => n + ':' + h.split(n).length).join(' ')); return h; } catch (e) { P('NO', tag, url, e.message); return ''; }
}
const links = (h, base, re) => [...new Set([...h.matchAll(/href="([^"#]+)"/g)].map(m => { try { return new URL(m[1], base).href; } catch { return ''; } }))].filter(u => re.test(u));
const near = (h, w, n = 260, max = 2) => { const t = strip(h); let i = -1, k = 0; while ((i = t.indexOf(w, i + 1)) >= 0 && k++ < max) P('   …', t.slice(Math.max(0, i - n / 2), i + n).replace(/\s+/g, ' ')); };
let h = await look('https://www.leedsunited.com/en/matches/mens/results', 'leeds results');
let l = links(h, 'https://www.leedsunited.com', /match/i); P('links', l.slice(0, 25).join(' , '));
h = await look('https://www.leedsunited.com/en/matches/mens/fixtures', 'leeds fixtures'); l = links(h, 'https://www.leedsunited.com', /match/i); P('links', l.slice(0, 25).join(' , '));
h = await look('https://www.leedsunited.com/sitemaps/sitemap/0.xml', 'sitemap'); const locs = [...h.matchAll(/<loc>([^<]+)/g)].map(m => m[1]); const vil = locs.filter(u => /villa|line-?up|team-news|full-time|match-report|starting/i.test(u)).slice(-0); P('sitemap', locs.length, vil.filter(u => /aston-villa/i.test(u)).slice(0, 30).join(' , ')); P('matchlike', locs.filter(u => /\/matches\//.test(u)).slice(0, 12).join(' , '));
h = await look('https://www.skysports.com/football/aston-villa-vs-leeds-united/teams/5619626684301403232', 'sky teams'); near(h, 'Trafford', 700, 1); near(h, 'Okafor', 500, 1); { const i = h.indexOf('Okafor'); P('   raw', h.slice(i - 900, i + 500).replace(/\s+/g, ' ')); }
h = await look('https://www.skysports.com/leeds-united-results', 'sky results'); P('links', links(h, 'https://www.skysports.com', /-vs-/).slice(0, 8).join(' , '));
h = await look('https://www.skysports.com/leeds-united-fixtures', 'sky fixtures'); P('links', links(h, 'https://www.skysports.com', /-vs-/).slice(0, 8).join(' , '));
h = await look('https://www.bbc.co.uk/sport/football/teams/leeds-united/scores-fixtures', 'bbc'); l = links(h, 'https://www.bbc.co.uk', /football\/(?:live|articles|\d)/); P('links', l.slice(0, 12).join(' , '));
for (const u of l.slice(0, 2)) { h = await look(u, 'bbc match'); const i = h.indexOf('Trafford'); P('   raw', h.slice(Math.max(0, i - 300), i + 700).replace(/\s+/g, ' ')); const j = h.search(/substitut/i); P('   sub', h.slice(j - 100, j + 500).replace(/\s+/g, ' ')); }
for (const u of ['https://www.leedsunited.com/en/news', 'https://www.sportsmole.co.uk/football/aston-villa/news/aston-villa-leeds-starting-lineups-confirmed-how-have-emery-farke-replaced-suspended-duo_611790.html', 'https://www.premierleague.com/en/matches', 'https://www.myfootballfacts.com/match/english-premier-league-2026-2027-aston-villa-vs-leeds-united-2026-12-26/', 'https://www.avfc.co.uk/news/2026/december/26/report-villa-v-leeds/']) { h = await look(u, 'other'); near(h, 'Zetterer', 700, 1); }
