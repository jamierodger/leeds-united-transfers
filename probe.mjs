import { UA } from './src/feeds.mjs'; import { readFileSync } from 'node:fs';
const c = Object.entries(JSON.parse(readFileSync('config/opponents.json'))).filter(([k]) => k[0] !== '_');
const j = await (await fetch('https://www.wikidata.org/w/api.php?' + new URLSearchParams({ action: 'wbgetentities', format: 'json', sites: 'enwiki', titles: c.map(x => x[1].wiki).join('|'), props: 'claims|labels', languages: 'en' }), { headers: { 'user-agent': UA } })).json();
for (const e of Object.values(j.entities)) console.log('P|', e.labels?.en?.value, (e.claims?.P2397 || []).map(x => x.mainsnak.datavalue?.value + ' ' + x.rank + (x.qualifiers?.P582 ? ' ended' : '')).join(' ; '));
