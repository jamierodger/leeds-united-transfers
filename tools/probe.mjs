import { UA, parseFeed, robotsAllows, clean } from '../src/feeds.mjs';
const C = `https://www.skysports.com/middlesbrough-news
https://www.skysports.com/rss/11691
https://www.skysports.com/rss/12040
https://www.gazettelive.co.uk/sport/football/transfer-news/?service=rss
https://www.gazettelive.co.uk/sport/football/football-news/?service=rss
https://www.chroniclelive.co.uk/all-about/middlesbrough-fc/?service=rss
https://www.mirror.co.uk/all-about/middlesbrough-fc/?service=rss
https://www.hartlepoolmail.co.uk/sport/football/middlesbrough/rss
https://www.sunderlandecho.com/topic/middlesbrough/rss
https://www.telegraph.co.uk/middlesbrough-fc/rss.xml
https://www.yorkshirepost.co.uk/sport/football/middlesbrough/rss
https://www.teamtalk.com/middlesbrough/feed
https://www.teamtalk.com/tag/middlesbrough/feed
https://thehardtackle.com/tag/middlesbrough/feed/
https://www.footballinsider247.com/tag/middlesbrough/feed/
https://www.footballinsider247.com/category/middlesbrough/feed/
https://www.insidefutbol.com/tag/middlesbrough/feed/
https://insidefutbol.com/category/middlesbrough/feed/
https://www.givemesport.com/feed/tag/middlesbrough/
https://tbrfootball.com/topic/middlesbrough/feed/
https://tbrfootball.com/tag/middlesbrough/feed/
https://www.caughtoffside.com/tag/middlesbrough/feed/
https://www.football-talk.co.uk/topics/middlesbrough/feed/
https://www.90min.com/teams/middlesbrough.rss
https://www.football365.com/middlesbrough/feed
https://www.planetfootball.com/tag/middlesbrough/feed
https://www.theguardian.com/football/championship/rss
https://www.theguardian.com/football/transfer-window/rss
https://www.nytimes.com/athletic/rss/championship/
https://www.nytimes.com/athletic/rss/football/middlesbrough/
https://feeds.bbci.co.uk/sport/football/championship/rss.xml
https://feeds.bbci.co.uk/sport/football/gossip/rss.xml
https://feeds.bbci.co.uk/sport/football/rss.xml
https://www.efl.com/news
https://www.efl.com/sitemap.xml
https://www.efl.com/rss
https://www.efl.com/news/2026/december/28/referee-appointments--29-december---2-january/
https://www.mfc.co.uk/news
https://www.mfc.co.uk/sitemap.xml
https://www.footballtransfers.com/en/rss
https://www.onefootball.com/en/team/middlesbrough-44
https://www.standard.co.uk/topic/middlesbrough-fc/rss
https://www.itv.com/news/tyne-tees
https://www.espn.co.uk/espn/rss/football/news
https://readboro.com/feed/
https://www.boropolis.com/feed/
https://boroguide.co.uk/feed/
https://onthesnout.wordpress.com/feed/
https://www.sportsmole.co.uk/football/transfer-talk.xml`.split('\n');
const robots = {};
for (const u of C) {
  const x = new URL(u); let out = u + ' | ';
  try {
    robots[x.origin] ??= await fetch(x.origin + '/robots.txt', { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(12000) }).then(async r => [r.status, r.ok ? await r.text() : '']).catch(e => [0, '']);
    const [rs, txt] = robots[x.origin], ok = !/^\s*</.test(txt) && txt ? robotsAllows(txt, x.pathname + x.search) : true; out += `robots ${rs} ${ok ? 'allowed' : 'NOT ALLOWED'} | `;
    if (!ok) { console.log('P ' + out); continue; }
    const r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) }), t = await r.text(); out += `${r.status} ${r.headers.get('content-type')} ${t.length} ${r.url === u ? '' : '-> ' + r.url} | `;
    if (/<(rss|feed|rdf:RDF)[\s>]/i.test(t.slice(0, 3000))) { const i = parseFeed(t), b = i.filter(z => /Middlesbrough|\bBoro\b/.test(z.title + ' ' + z.desc + z.tags)); out += `FEED ${i.length} items, ${b.length} Boro, newest ${i[0]?.date?.toISOString?.()}`; console.log('P ' + out); for (const z of b.slice(0, 5)) console.log('P      ' + z.date.toISOString().slice(0, 10) + ' ' + z.title.slice(0, 130)); continue; }
    const links = [...new Set([...t.matchAll(/href="([^"]*(?:rss|referee-appoint|\/feed|middlesbrough[^"]*news|\/news\/2026|\/news\/2027)[^"]*)"/gi)].map(m => m[1]))].slice(0, 12); out += 'page ' + clean(t.match(/<title>([^<]*)/)?.[1] || '') + ' ' + JSON.stringify(links) + ` refs:${(t.match(/Referee:/g) || []).length}`;
    if (/referee-app/.test(u)) { const k = t.indexOf('Middlesbrough v'); console.log('P RAW ' + JSON.stringify(t.slice(k - 300, k + 700))); }
    if (/skysports.com\/midd/.test(u)) { const k = t.indexOf('lankshear-transfer'); console.log('P RAW ' + JSON.stringify(t.slice(k - 1500, k + 700))); }
    console.log('P ' + out);
  } catch (e) { console.log('P ' + out + 'FAILED ' + e.message + ' ' + (e.cause?.code || '')); }
}
