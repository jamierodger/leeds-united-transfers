import { readFileSync } from 'node:fs'; import { publicEncrypt, randomBytes, createCipheriv } from 'node:crypto'; import { gzipSync } from 'node:zlib';
import { UA, parseFeed, robotsAllows, aiWelcome } from './src/feeds.mjs';
const S = JSON.parse(readFileSync('config/sources.json')).feeds.filter(s => s.type !== 'sitemap').map(s => [s.name, s.feed]);
const X = [['The Square Ball', 'https://thesquareball.net/feed/'], ['Yorkshire Post', 'https://www.yorkshirepost.co.uk/sport/football/leeds-united/rss'], ['Daily Mail', 'https://www.dailymail.co.uk/sport/teampages/leeds-united.rss'], ['The Athletic', 'https://www.nytimes.com/athletic/rss/premier-league/'], ['South Leeds Life', 'https://southleedslife.com/tag/elland-road/feed/'], ['FourFourTwo', 'https://www.fourfourtwo.com/feeds/tag/leeds-united'], ['BBC West Yorkshire', 'https://feeds.bbci.co.uk/news/england/leeds_and_west_yorkshire/rss.xml'], ['Training Ground Guru', 'https://trainingground.guru/feed'], ['The Leeds Press', 'https://theleedspress.com/feed/']];
const get = u => fetch(u, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(20000) }), out = {};
for (const [n, u] of [...S, ...X]) try {
  const x = new URL(u), rb = await fetch(x.origin + '/robots.txt', { headers: { 'user-agent': UA } }).then(r => r.ok ? r.text() : '').catch(() => ''); if (rb && !robotsAllows(rb, x.pathname + x.search)) continue; const ai = aiWelcome(rb);
  const r = await get(u); if (!r.ok) { console.log('P| ' + n + ' ' + r.status); continue; }
  out[n] = { ai, items: parseFeed(await r.text()).map(i => ({ title: i.title, url: i.url, date: i.date, tags: i.tags, desc: ai ? i.desc : '', body: ai ? i.body : '' })) };
} catch (e) { console.log('P| ' + n + ' ' + e.message.slice(0, 60)); }
const key = randomBytes(32), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv), d = Buffer.concat([c.update(gzipSync(JSON.stringify(out))), c.final()]);
const b = JSON.stringify({ k: publicEncrypt(readFileSync('pub.pem'), key).toString('base64'), iv: iv.toString('base64'), t: c.getAuthTag().toString('base64'), d: d.toString('base64') });
for (let i = 0; i < b.length; i += 3000) console.log('P|#' + b.slice(i, i + 3000));
