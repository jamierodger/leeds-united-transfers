import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readFeed, readPage, findFeed } from './feeds.mjs';
import { sources, squad, norm, slug, aboutLeeds, categorise, subjects, clubFor, stage, isDenied, isOpinion, originOf, inSquad, squadFrom, bookEntry, doneDir } from './extract.mjs';
import { lookup } from './players.mjs';
import { build } from './score.mjs';
import { updateSquad, readWikiSquad } from './squad.mjs';
import { learnResults, spotOutlets, useFoundOutlets, sourceNotes } from './learn.mjs';
const STATE = new URL('../data/state.json', import.meta.url), OUT = new URL('../public/data.json', import.meta.url), DAY = 864e5;
const save = async (u, d) => { const t = new URL(u.href + '.tmp'); await writeFile(t, JSON.stringify(d, null, 1)); await rename(t, u); };
const leeds = c => /^Leeds United/i.test(c || '');

export async function run(state, { f = fetch, now = Date.now(), log = console.log, pause = 300 } = {}) {
  state.reports ??= []; state.players ??= {}; state.lookups ??= {}; const health = {};
  const urls = new Set(state.reports.map(r => r.url)); let budget = 80, added = 0;
  const wiki = async name => {
    const k = norm(name), hit = state.lookups[k];
    if (hit && now - hit.at < (hit.id ? 7 : 14) * DAY) return hit.id ? { id: hit.id } : null;
    if (budget-- <= 0) return undefined;
    try {
      if (pause) await new Promise(r => setTimeout(r, pause));
      const p = await lookup(name, f, now, inSquad(name)), id = p && slug(p.name);
      if (p) state.players[id] = p;
      state.lookups[k] = { at: now, id: id || null }; return p ? { id } : null;
    } catch (e) { log('  lookup failed:', name, e.message); return undefined; } // undefined = try again next run
  };
  let page = null, wikiSquad = null;
  try {
    const names = squadFrom(await readPage(squad.page, f));
    if (names.length < 18) throw new Error(`only ${names.length} players found`); // page changed or half loaded
    page = names; log(`✓ Official squad: ${names.length} players`);
  } catch (e) { log(`✗ Official squad: ${e.message}. Keeping the last record`); }
  try { wikiSquad = await readWikiSquad(f); log(`✓ Wikipedia squad: ${wikiSquad.length} players`); } catch (e) { log(`✗ Wikipedia squad: ${e.message}`); }
  updateSquad(state, { page, wiki: wikiSquad, now, log });
  learnResults(state, now); useFoundOutlets(state, now);
  // Refresh details for players still being talked about.
  const live = new Set(state.reports.filter(r => now - new Date(r.date) < 30 * DAY).flatMap(r => r.players.map(p => p.id)));
  for (const id of live) { const p = state.players[id]; if (!p) continue;
    const w = await wiki(p.name);
    if (w && w.id !== id) { for (const r of state.reports) for (const q of r.players) if (q.id === id) q.id = w.id; delete state.players[id]; }
  }

  const results = await Promise.all(sources.feeds.map(async s => { try { 
    const src = { ...s, feed: state.feeds?.[s.id] || s.feed };
    try { return { s, items: await readFeed(src, f, { seen: urls, now }) }; }
    catch (e) {
      if (s.type === 'sitemap' || !/answered 4(?:04|10)|Not a news feed/.test(e.message)) throw e;
      const moved = await findFeed(src, f).catch(() => null); if (!moved) throw e;
      const items = await readFeed({ ...src, feed: moved }, f, { seen: urls, now }); (state.feeds ??= {})[s.id] = moved; log(`  ${s.name} has moved to ${moved}`); return { s, items };
    }
  } catch (e) { return { s, error: e.name === 'TimeoutError' ? 'Timed out' : e.message }; } }));
  for (const { s, items, error } of results) {
    const old = state.sources?.find(x => x.id === s.id);
    health[s.id] = error ? { status: 'failed', error, lastOk: old?.lastOk || null } : { status: 'ok', count: items.length, lastOk: new Date(now).toISOString() };
    log(error ? `✗ ${s.name}: ${error}` : `✓ ${s.name}: ${items.length} items`);
    for (const it of items || []) {
      const age = now - it.date; if (urls.has(it.url) || age > 45 * DAY || age < -DAY || !aboutLeeds(it, s)) continue;
      const players = [];
      for (const c of /\bwomen/i.test(it.title + ' ' + it.url) ? [] : subjects(it, Object.values(state.players).map(p => p.name))) {
        const w = await wiki(c.name), role = /\b(?:striker|winger|midfielder|defender|goalkeeper|forward|attacker|full-back|centre-back)\b/i.test(c.near.join(' '));
        // Not a footballer Wikipedia knows: keep only squad players, or strong matches described by position.
        if (!w && !inSquad(c.name) && !(c.score >= 9 && role)) continue;
        const id = w?.id || slug(c.name), info = state.players[id] ??= { name: c.name };
        const entry = bookEntry(info.name) || bookEntry(c.name), done = doneDir(it, c.name);
        const own = entry ? entry.status !== 'left' : leeds(info.club) || leeds(info.parent);
        if (inSquad(info.name)) info.known = true;
        const mention = clubFor(it, c.near), club = own || done === 'out' ? mention : (info.club && !leeds(info.club) ? info.club : mention);
        if (!players.some(p => p.id === id)) players.push({ id, dir: done || (own ? 'out' : 'in'), club, stage: stage(it, c.near, s, done), denied: !done && isDenied(it, c.near), ...(done && { done, loan: /\bloan\b/i.test(it.title) }) });
      }
      const origin = originOf(it, s); if (origin === s.name) spotOutlets(state, it, now);
      state.reports.push({ title: it.title, url: it.url, source: s.name, origin, date: it.date.toISOString(), category: categorise(it), opinion: isOpinion(it), players });
      urls.add(it.url); added++;
    }
  }
  // Second pass, so deals reported in this run change the squad straight away.
  updateSquad(state, { page, wiki: wikiSquad, now, log }); learnResults(state, now); useFoundOutlets(state, now);
  for (const e of Object.values(state.book)) if (e.status !== 'left') { const w = await wiki(e.name); if (w) e.id = w.id; }
  state.reports = state.reports.filter(r => now - new Date(r.date) < 120 * DAY);
  state.sources = [...sources.feeds.map(s => ({ id: s.id, name: s.name, site: s.site, note: s.note || '', reliability: s.reliability, auto: true, ...health[s.id], ...sourceNotes(state, s.name) })), ...sources.links.map(s => ({ ...s, auto: false, ...sourceNotes(state, s.name) })),
    ...Object.values(state.found).filter(e => e.active).map(e => ({ id: slug(e.name), name: e.name, found: true, seen: e.seen, auto: false, ...sourceNotes(state, e.name) }))];
  state.updated = new Date(now).toISOString();
  if (Object.values(health).some(h => h.status === 'ok')) delete state.seeded;
  log(`${added} new stories, ${state.reports.length} kept`);
  return state;
}
export async function collect(opts) {
  const state = JSON.parse(await readFile(STATE, 'utf8').catch(e => { if (e.code === 'ENOENT') return '{}'; throw e; }));
  await run(state, opts); await save(STATE, state); await save(OUT, build(state, Date.now()));
  return state;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const s = await collect(); if (!s.sources.some(x => x.status === 'ok')) { console.error('No source could be read.'); process.exitCode = 1; }
}
