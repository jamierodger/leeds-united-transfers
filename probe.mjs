import { readFileSync } from 'node:fs'; import { updateVideos, videosView, CONFIG, channelOf } from './src/videos.mjs';
const R = JSON.parse(readFileSync('results.json')), log = x => console.log('P|', x), show = (s, r) => { for (const m of videosView(s, r).matches) console.log('P|', m.opponent, '| short', m.short.map(x => x.by + ' ' + x.secs), '| long', m.long.map(x => x.by + ' ' + x.secs + (x.uk === false ? ' notUK' : '')), '| out', m.out.map(x => x.by)); };
let units = 0; const f = (u, o) => { units++; return fetch(u, o); };
const s = {}; await updateVideos(s, R, { f, log }); show(s, R); console.log('P| calls', units);
// nothing typed in by hand and no playlist: as it will be for a brand new match (Hull v Liverpool style check uses the Villa game)
units = 0; const bare = JSON.parse(JSON.stringify(CONFIG)); bare.found = {}; delete bare.sources.sky.playlist; const t = {}, V = R.filter(r => r.opponent === 'Aston Villa'); await updateVideos(t, V, { f, log, config: bare }); show(t, V); console.log('P| fresh calls', units);
const ask = async (p, q) => (await (await fetch('https://www.googleapis.com/youtube/v3/' + p + '?' + new URLSearchParams(q), { headers: { 'x-goog-api-key': process.env.YOUTUBE_KEY } })).json()).items || []; for (const c of ['Hull City', 'Nott’m Forest']) console.log('P|', c, await channelOf(c, fetch, ask));
