import { readFileSync } from 'node:fs'; import { lookupSocials } from './src/socials.mjs';
const d = JSON.parse(readFileSync('public/data.json')), t = d.squad.filter(p => p.wiki).map(p => decodeURIComponent(p.wiki.split('/wiki/')[1]).replace(/_/g, ' '));
const m = await lookupSocials([...t, 'Leeds United F.C.']); console.log(m.size, 'of', t.length + 1);
for (const [k, v] of m) console.log('SOC', k, '| ig', v.ig?.name || '-', v.ig?.verified ? 'V' : '', '| x', v.x?.name || '-', v.x?.verified ? 'V' : '');
