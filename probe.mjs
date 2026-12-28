import { readFileSync } from 'node:fs'; import { lookupPages } from './src/players.mjs';
const s = JSON.parse(readFileSync('data/state.json')), d = JSON.parse(readFileSync('public/data.json')), want = Object.values(s.players).filter(p => p.wiki).map(p => decodeURIComponent(p.wiki.split('/wiki/')[1]).replace(/_/g, ' ')), got = await lookupPages(want);
console.log('P| ' + want.map(w => (got.get(w)?.name || w) + ': ' + got.get(w)?.nat).join(' ; '));
