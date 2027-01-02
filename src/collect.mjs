import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readFeed, readPage, findFeed } from './feeds.mjs';
import { sources, squad, norm, slug, aboutClub, isNoise, isOpinion, clubFor, inSquad, squadFrom, bookEntry, isRoundup, mayStay } from './extract.mjs';
import { lookup, lookupPages } from './players.mjs';
import { build } from './score.mjs';
import { updateMatchday, matchdayView } from './matchday.mjs';
import { updateLeague, leagueView } from './league.mjs';
import { updateSeason, seasonView, loansOut, mendLoans } from './season.mjs';
import { updateDetails, addDetails } from './details.mjs';
import { updateSheets } from './teams.mjs';
import { updateReport } from './report.mjs';
import { windowView, recordView } from './window.mjs';
import { writeBrief, asker, corrections } from './brief.mjs';
import { updateSquad, readWikiSquad, key } from './squad.mjs';
import { readStory } from './read.mjs';
import { setLessons, topicFor } from './topics.mjs';
import { IF_TITLE, aboutCover } from './claims.mjs';
import { secondRead, applyCorrections, applyLessons } from './reader.mjs';
import { learnResults, noteHeadline, useHonesty, spotOutlets, useFoundOutlets, sourceNotes } from './learn.mjs';
import { updateSocials } from './socials.mjs';
import { updateVideos, videosView } from './videos.mjs';
import { club, ownFile, looksUs } from './club.mjs';
const STATE = ownFile('data', 'state.json'), OUT = ownFile('public', 'data.json'), DAY = 864e5;
const save = async (u, d) => { const t = new URL(u.href + '.tmp'); await mkdir(new URL('.', u), { recursive: true }); await writeFile(t, JSON.stringify(d, null, 1)); await rename(t, u); };

// Teams we play within a week of a story.
export function rivalsAt(state, date) {
  const L = state.league, us = L?.names && Object.keys(L.names).find(c => looksUs(L.names[c])), soon = d => Math.abs(new Date(d) - date) < 7 * 864e5;
  return [...new Set([...(L?.fixtures || []).filter(x => (x.home === us || x.away === us) && soon(x.date)).map(x => L.names[x.home === us ? x.away : x.home]), ...(state.matchday?.fixtures || []).filter(x => soon(x.date)).map(x => x.opponent)])];
}
export async function run(state, { f = fetch, now = Date.now(), log = console.log, pause = 1500, gist: opts_gist, ask = null, fixes = null } = {}) {
  const gist = opts_gist ?? new Map(), texts = new Map();
  state.reports ??= []; state.players ??= {}; state.lookups ??= {}; const health = {};
  const urls = new Set(state.reports.map(r => r.url)); let budget = 25, added = 0;
  const wiki = async name => {
    const k = norm(name), hit = state.lookups[k];
    if (hit && now - hit.at < (hit.id ? 7 : 14) * DAY) return hit.id ? { id: hit.id } : null;
    if (budget-- <= 0) return undefined;
    try {
      if (pause) await new Promise(r => setTimeout(r, pause));
      const p = await lookup(name, f, now, inSquad(name)), id = p && slug(p.name);
      if (p) state.players[id] = p;
      state.lookups[k] = { at: now, id: id || null }; return p ? { id } : null;
    } catch (e) { log('  lookup failed:', name, e.message); if (/429|503|maxlag/.test(e.message)) budget = 0; return undefined; } // undefined = try again next run
  };
  let page = null, wikiSquad = null;
  if (squad.page) try {
    const names = squadFrom(await readPage(squad.page, f));
    if (names.length < 18) throw new Error(`only ${names.length} players found`); // page changed or half loaded
    page = names; log(`✓ Official squad: ${names.length} players`);
  } catch (e) { log(`✗ Official squad: ${e.message}. Keeping the last record`); }
  try { wikiSquad = await readWikiSquad(f); log(`✓ Wikipedia squad: ${wikiSquad.filter(x => x.status === 'here').length} players, ${wikiSquad.filter(x => x.status === 'loan-out').length} out on loan${wikiSquad.note ? '. ' + wikiSquad.note : ''}`); } catch (e) { log(`✗ Wikipedia squad: ${e.message}`); }
  updateSquad(state, { page, wiki: wikiSquad, now, log });
  learnResults(state, now); useFoundOutlets(state, now); useHonesty(state); setLessons(state.lessons);
  await updateSeason(state, { f, now, log });
  mendLoans(state, now, log);
  // Refresh the whole squad and everyone being talked about in one or two requests, once a day.
  const live = new Set(state.reports.filter(r => now - new Date(r.date) < 30 * DAY).flatMap(r => r.players.map(p => p.id)));
  const lent = loansOut(state, now).filter(d => d.page);
  const more = state.details !== 2; // once: add nationality for everyone, not only those in the news
  if (more || now - (state.detailsAt || 0) > 20 * 36e5 || lent.some(d => !state.lookups[norm(d.name)])) try {
    const want = new Map(); // page -> name we know the player by
    for (const e of Object.values(state.book)) if (e.status !== 'left' && e.page) want.set(e.page, e.name);
    for (const d of lent) want.set(d.page, d.name);
    for (const id of more ? Object.keys(state.players) : live) { const p = state.players[id]; if (p?.wiki) want.set(decodeURIComponent(p.wiki.split('/wiki/')[1]).replace(/_/g, ' '), p.name); }
    if (want.size) {
      const got = await lookupPages([...want.keys()], f, now);
      for (const [page, name] of want) { const d = got.get(page); if (d) { const id = slug(d.name); state.players[id] = d; state.lookups[norm(name)] = state.lookups[norm(d.name)] = { at: now, id }; } }
      for (const d of lent) state.lookups[norm(d.name)] ??= { at: now, id: null }; // no page: do not ask every run
      state.detailsAt = now; state.details = 2; log(`✓ Player details: ${got.size ? [...want.keys()].filter(p => got.has(p)).length : 0} of ${want.size}`);
    }
  } catch (e) { log(`✗ Player details: ${e.message}`); }
  await updateSocials(state, { f, now, log });
  for (const id of live) { const p = state.players[id]; if (!p || p.wiki) continue;
    const w = await wiki(p.name);
    if (w && w.id !== id) { for (const r of state.reports) for (const q of r.players) if (q.id === id) q.id = w.id; delete state.players[id]; }
  }

  state.passed ??= {}; for (const u in state.passed) if (now - state.passed[u] > 150 * DAY) delete state.passed[u];
  const results = await Promise.all(sources.feeds.map(async s => { try { 
    const src = { ...s, feed: state.feeds?.[s.id] || s.feed }, seen = new Set([...urls, ...Object.keys(state.passed)]);
    try {
      const items = await readFeed(src, f, { seen, now });
      // also: the same outlet's other feeds. They can cover more than the club, so the headline has to name it.
      for (const u of s.also || []) try { const had = new Set(items.map(i => i.url)); items.push(...(await readFeed({ ...src, feed: u }, f, { now })).filter(i => !had.has(i.url) && aboutClub(i, { ...s, clubOnly: false, titled: true }))); } catch (e) { log(`  ${s.name}, second feed: ${e.message}`); }
      return { s, items };
    }
    catch (e) {
      if (s.type || !/answered 4(?:04|10)|Not a news feed/.test(e.message)) throw e;
      const moved = await findFeed(src, f).catch(() => null); if (!moved) throw e;
      const items = await readFeed({ ...src, feed: moved }, f, { seen: urls, now }); (state.feeds ??= {})[s.id] = moved; log(`  ${s.name} has moved to ${moved}`); return { s, items };
    }
  } catch (e) { return { s, error: e.name === 'TimeoutError' ? 'Timed out' : e.message }; } }));
  // A site about one thing covers every club, so only its stories about us go any further.
  for (const r of results) if (r.s.topic && r.items) r.items = [...r.items, ...(r.s.earlier || []).map(e => ({ desc: '', body: '', tags: [], ...e, date: new Date(e.date) }))].filter(i => aboutClub(i, r.s));
  // Once: read every story still in the feeds again with the new rules, and re-sort the older ones from their headlines.
  if (state.reader !== 3) {
    state.honesty = {}; // counted afresh as the stories are read again
    const fresh = new Map(results.flatMap(({ s, items }) => (items || []).filter(i => aboutClub(i, s)).map(i => [i.url, 1])));
    state.reports = state.reports.filter(r => { if (isNoise(r)) return false; if (!fresh.has(r.url)) return true; urls.delete(r.url); return false; });
    for (const r of state.reports) { const it = { ...r, desc: '', body: '', tags: [] }, t = topicFor(it); delete r.unsure; r.kind = r.kind || (isOpinion(it) ? 'opinion' : IF_TITLE.test(r.title) ? 'if' : 'report'); r.opinion = r.kind === 'opinion';
      r.players = r.players.filter(p => p.done || p.dir !== 'out' || !aboutCover(r, state.players[p.id]?.name ?? p.id)); r.category = r.players.length ? 'Transfer talk' : t.topic === 'Transfer talk' || t.topic !== 'Other club news' ? t.topic : r.category === 'Transfer talk' ? 'Other club news' : r.category; }
    state.reader = 3; log(`  Reading ${fresh.size} stories again with the new rules`);
  }
  const titles = new Map(state.reports.map(r => [norm(r.title), r.source]));
  for (const { s, items, error } of results) {
    const old = state.sources?.find(x => x.id === s.id);
    health[s.id] = error ? { status: 'failed', error, lastOk: old?.lastOk || null } : { status: 'ok', count: items.length, lastOk: new Date(now).toISOString() };
    log(error ? `✗ ${s.name}: ${error}` : `✓ ${s.name}: ${items.length} items${items[0]?.ai === false ? ' (headlines only for the AI)' : ''}`);
    for (const it of items || []) {
      // A leak is often updated in place, such as when a real photo turns up: move it back to the top.
      if (s.topic && urls.has(it.url)) { const r = state.reports.find(r => r.url === it.url); if (r && it.date > new Date(r.date) && it.date - now < DAY) { r.title = it.title; r.date = it.date.toISOString(); } }
      const age = now - it.date; if (urls.has(it.url)) continue;
      if (age > 45 * DAY || age < -DAY || !aboutClub(it, s)) { if (s.type) state.passed[it.url] = now; continue; } // a page read one story at a time: do not open this one again
      if (s.sister && titles.get(norm(it.title)) === s.sister) continue; // the same article on a sister site
      const { later, ...r } = await readStory(it, s, { state, wiki, rivals: rivalsAt(state, it.date) });
      if (later && age < 21 * DAY) continue; // a name could not be checked: try this story again next run
      if (r.origin === s.name || r.vague) spotOutlets(state, it, now);
      if (r.players.length && !r.opinion && (it.body || it.desc)) noteHeadline(state, s.name, r.misleading);
      state.reports.push({ title: it.title, url: it.url, source: s.name, date: it.date.toISOString(), ...r }); titles.set(norm(it.title), s.name);
      urls.add(it.url); added++;
    }
  }
  applyLessons(state, log); applyCorrections(state, fixes, log);
  for (const { s, items } of results) for (const it of items || []) texts.set(it.url, { it, s });
  await secondRead(state, { ask, texts, now, log, reread: async (r, hint) => {
    const { it, s } = texts.get(r.url), { later, ...n } = await readStory(it, s, { state, wiki, rivals: rivalsAt(state, it.date), hint });
    if (later) { delete r.ai; return false; } if (!n.players.length) return false; Object.assign(r, n); return true; } }).catch(e => log('✗ Second reader: ' + e.message));
  // Repairs older records made before match opponents were ruled out as buying clubs.
  if (!state.rivalsFixed && state.league?.fixtures) { for (const r of state.reports) { const near = rivalsAt(state, new Date(r.date)); for (const p of r.players) if (p.dir === 'out' && p.club && near.some(x => norm(x).includes(norm(p.club)) || norm(p.club).includes(norm(x)))) p.club = clubFor({ title: r.title }, [], { rivals: near, own: true }); } state.rivalsFixed = true; }
  // Repairs older records: names listed in a roundup headline, and loan players whose story is about staying for good.
  if (!state.roundupsFixed) { for (const r of state.reports) { if (isRoundup(r)) r.players = r.players.filter(p => p.done); for (const p of r.players) { const e = bookEntry(state.players[p.id]?.name ?? p.id); if (p.dir === 'out' && !p.done && e?.loanFrom && e.status === 'here' && mayStay(r, [r.title])) Object.assign(p, { dir: 'stay', club: e.loanFrom }); } } state.roundupsFixed = true; }
  // Second pass, so deals reported in this run change the squad straight away.
  updateSquad(state, { page, wiki: wikiSquad, now, log }); learnResults(state, now); useFoundOutlets(state, now);
  for (const e of Object.values(state.book)) if (e.status !== 'left') e.id = state.lookups[key(e.name)]?.id || e.id;
  // A few lines of each story for the AI summary, only from sites that allow AI. Held in memory, never saved.
  for (const { items } of results) for (const i of items || []) if (i.ai) gist.set(i.url, (i.body || i.desc).slice(0, 700));
  // A club whose own fixture page cannot be read takes its fixtures from the league's list, so that has to come first.
  const league = () => updateLeague(state, { f, now, log }).catch(e => log('✗ League: ' + e.message)), first = !club.pages.fixtures; if (first) await league();
  await updateMatchday(state, results.flatMap(r => (r.items || []).map(i => ({ ...i, source: r.s.name }))), { f, now, log });
  if (!first) await league();
  await updateSheets(state, { f, now, log }).catch(e => log('✗ Team sheets: ' + e.message));
  await updateReport(state, results.flatMap(r => r.items || []), { f, now, log }).catch(e => log('✗ Match report: ' + e.message));
  await updateVideos(state, leagueView(state, now)?.results || [], { items: results.flatMap(r => r.items || []), f, now, log }).catch(e => log('✗ Videos: ' + e.message));
  await updateDetails(state, { f, now, log }).catch(e => log('✗ Match details: ' + e.message));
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
  const gist = new Map(), f = opts?.f || fetch;
  const ask = await asker(f).catch(e => { console.log('✗ AI: ' + e.message); return null; }), fixes = await corrections(f).catch(e => { console.log('  Corrections not read: ' + e.message); return null; });
  await run(state, { ...opts, gist, ask, fixes });
  const view = () => { const now = Date.now(), league = leagueView(state, now), season = seasonView(state, now); return { ...build(state, now), matchday: addDetails(state, matchdayView(state, now), league, now), league, season, window: windowView(season.deals, season.loans, now), record: recordView(state), videos: videosView(state, league?.results || []), brief: state.brief ? { at: state.brief.at, overall: state.brief.overall, points: state.brief.points, stories: state.brief.stories } : null }; };
  await writeBrief(state, view(), { gist }).catch(e => console.log('✗ AI summary: ' + e.message));
  await save(STATE, state); await save(OUT, view());
  return state;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const s = await collect(); if (!s.sources.some(x => x.status === 'ok')) { console.error('No source could be read.'); process.exitCode = 1; }
}
