import { readFileSync } from 'node:fs'; import { updateMatchday, matchdayView } from './src/matchday.mjs'; import { readFeed } from './src/feeds.mjs';
const state = JSON.parse(readFileSync('data/state.json')), log = x => console.log('P|', x), S = JSON.parse(readFileSync('config/sources.json')), list = Array.isArray(S) ? S : S.sources;
const items = []; for (const s of list) try { const r = await readFeed(s, fetch); items.push(...r.map(i => ({ ...i, source: s.name }))); } catch (e) { log('feed ' + s.name + ' ' + e.message); }
log('items ' + items.length);
const show = () => { const v = matchdayView(state, Date.now()); for (const k of ['leeds', 'them']) for (const p of v[k].players) log([k, p.name, p.status, p.why, p.source, p.date.slice(0, 16)].join(' | ')); };
for (let i = 0; i < 2; i++) { await updateMatchday(state, items, { log }); log('--- after run ' + (i + 1)); show(); }
for (const [k, r] of Object.entries(state.matchday.read)) if (r.title && +new Date(r.date) > Date.now() - 36 * 36e5) log('read ' + k.split('|')[0] + ' | ' + r.source + ' | ' + r.title + ' | ' + r.players.map(p => p.name + ' ' + p.status).join(', '));
