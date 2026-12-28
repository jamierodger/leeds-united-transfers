import { robotsAllows, UA } from './src/feeds.mjs';
const P = (...a) => console.log('P| ' + a.join(' ')), get = (u, h = {}) => fetch(u, { headers: { 'user-agent': UA, ...h } });
const robots = await (await get('https://www.youtube.com/robots.txt')).text(); for (const p of ['/feeds/videos.xml', '/oembed', '/embed/UBu4InaV-7o', '/watch', '/playlist', '/@LeedsUnited/videos']) P('robots', p, robotsAllows(robots, p));
for (const id of ['UBu4InaV-7o', 'XXqqHfTys1s', 'O-kvBpVzp0k', '7HMnRcndZrs']) { const r = await get('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)), j = await r.json().catch(() => ({})); P(id, r.status, j.title, '|', j.author_name, j.author_url); }
for (const q of ['Q1128631', 'Q1086524', 'Q1631']) {}
const s = await (await get('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&sites=enwiki&titles=' + encodeURIComponent('Leeds United F.C.|NBC Sports|Sky Sports|Premier League|BBC Sport') + '&props=claims|labels&languages=en')).json();
for (const e of Object.values(s.entities)) P(e.id, e.labels?.en?.value, JSON.stringify((e.claims?.P2397 || []).map(c => [c.mainsnak.datavalue?.value, c.rank, (c.qualifiers?.P1810 || c.qualifiers?.P11245 || []).map(x => x.datavalue?.value).join()])));
