import { wikiApi } from './src/players.mjs';
const q = await wikiApi({ titles: 'Ethan Ampadu|Tarik Muharemović|Mika Biereth|Joël Piroe|Jayden Lienou|Sam Chambers (footballer, born 2007)|Wilson Isidor', rvsection: '0' });
for (const p of q.pages) { const t = p.revisions?.[0].slots.main.content || ''; console.log('P| ' + p.title + ' ## ' + (t.match(/[^\n]*national[^\n]{0,160}/gi) || []).map(x => x.slice(-260)).join(' ~ ').slice(0, 1300)); }
