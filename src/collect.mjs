import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readFeed, readPage, findFeed } from './feeds.mjs';
import { sources, squad, norm, slug, aboutLeeds, categorise, subjects, clubFor, stage, isDenied, isOpinion, originOf, inSquad, squadFrom, bookEntry, doneDir, isTransferStory, wantedByLeeds, isRoundup, moveProof, mayStay } from './extract.mjs';
import { lookup, lookupPages } from './players.mjs';
import { build } from './score.mjs';
import { updateMatchday, matchdayView } from './matchday.mjs';
import { updateLeague, leagueView } from './league.mjs';
import { updateSeason, seasonView, loansOut } from './season.mjs';
import { updateDetails, addDetails } from './details.mjs';
import { windowView, recordView } from './window.mjs';
import { writeBrief } from './brief.mjs';
import { updateSquad, readWikiSquad, key } from './squad.mjs';
import { learnResults, spotOutlets, useFoundOutlets, sourceNotes } from './learn.mjs';
import { updateSocials } from './socials.mjs';
const STATE = new URL('../data/state.json', import.meta.url), OUT = new URL('../public/data.json', import.meta.url), DAY = 864e5;
const save = async (u, d) => { const t = new URL(u.href + '.tmp'); await writeFile(t, JSON.stringify(d, null, 1)); await rename(t, u); };
const leeds = c => /^Leeds United/i.test(c || '');

// Teams Leeds play within a week of a story.
export function rivalsAt(state, date) {
  const L = state.league, us = L?.names && Object.keys(L.names).find(c => /^Leeds/.test(L.names[c])), soon = d => Math.abs(new Date(d) - date) < 7 * 864e5;
  return [...new Set([...(L?.fixtures || []).filter(x => (x.home === us || x.away === us) && soon(x.date)).map(x => L.names[x.home === us ? x.away : x.home]), ...(state.matchday?.fixtures || []).filter(x => soon(x.date)).map(x => x.opponent)])];
}
export async function run(state, { f = fetch, now = Date.now(), log = console.log, pause = 1500, gist: opts_gist } = {}) {
  const gist = opts_gist ?? new Map();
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
  try {
    const names = squadFrom(await readPage(squad.page, f));
    if (names.length < 18) throw new Error(`only ${names.length} players found`); // page changed or half loaded
    page = names; log(`✓ Official squad: ${names.length} players`);
  } catch (e) { log(`✗ Official squad: ${e.message}. Keeping the last record`); }
  try { wikiSquad = await readWikiSquad(f); log(`✓ Wikipedia squad: ${wikiSquad.filter(x => x.status === 'here').length} players, ${wikiSquad.filter(x => x.status === 'loan-out').length} out on loan${wikiSquad.note ? '. ' + wikiSquad.note : ''}`); } catch (e) { log(`✗ Wikipedia squad: ${e.message}`); }
  updateSquad(state, { page, wiki: wikiSquad, now, log });
  learnResults(state, now); useFoundOutlets(state, now);
  await updateSeason(state, { f, now, log });
  // Refresh the whole squad and everyone being talked about in one or two requests, once a day.
  const live = new Set(state.reports.filter(r => now - new Date(r.date) < 30 * DAY).flatMap(r => r.players.map(p => p.id)));
  const lent = loansOut(state, now).filter(d => d.page);
  if (now - (state.detailsAt || 0) > 20 * 36e5 || lent.some(d => !state.lookups[norm(d.name)])) try {
    const want = new Map(); // page -> name we know the player by
    for (const e of Object.values(state.book)) if (e.status !== 'left' && e.page) want.set(e.page, e.name);
    for (const d of lent) want.set(d.page, d.name);
    for (const id of live) { const p = state.players[id]; if (p?.wiki) want.set(decodeURIComponent(p.wiki.split('/wiki/')[1]).replace(/_/g, ' '), p.name); }
    if (want.size) {
      const got = await lookupPages([...want.keys()], f, now);
      for (const [page, name] of want) { const d = got.get(page); if (d) { const id = slug(d.name); state.players[id] = d; state.lookups[norm(name)] = state.lookups[norm(d.name)] = { at: now, id }; } }
      for (const d of lent) state.lookups[norm(d.name)] ??= { at: now, id: null }; // no page: do not ask every run
      state.detailsAt = now; log(`✓ Player details: ${got.size ? [...want.keys()].filter(p => got.has(p)).length : 0} of ${want.size}`);
    }
  } catch (e) { log(`✗ Player details: ${e.message}`); }
  await updateSocials(state, { f, now, log });
  for (const id of live) { const p = state.players[id]; if (!p || p.wiki) continue;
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
    log(error ? `✗ ${s.name}: ${error}` : `✓ ${s.name}: ${items.length} items${items[0]?.ai === false ? ' (headlines only for the AI)' : ''}`);
    for (const it of items || []) {
      const age = now - it.date; if (urls.has(it.url) || age > 45 * DAY || age < -DAY || !aboutLeeds(it, s)) continue;
      const players = []; let later = false;
      for (const c of /\bwomen/i.test(it.title + ' ' + it.url) || !(isTransferStory(it) || s.id === 'official') ? [] : subjects(it, Object.values(state.players).map(p => p.name))) {
        const w = await wiki(c.name), role = /\b(?:striker|winger|midfielder|defender|goalkeeper|forward|attacker|full-back|centre-back)\b/i.test(c.near.join(' '));
        // Not a footballer Wikipedia knows: keep only squad players, or strong matches described by position.
        if (w === undefined && !inSquad(c.name)) { later = true; continue; } // could not check: try this story again next run
        if (!w && !inSquad(c.name) && !(c.score >= 9 && role)) continue;
        const id = w?.id || slug(c.name), info = state.players[id] ??= { name: c.name };
        const entry = bookEntry(info.name) || bookEntry(c.name), done = doneDir(it, c.name);
        const own = entry ? entry.status !== 'left' : leeds(info.club) || leeds(info.parent);
        if (s.id === 'official' && !done) continue; // the club's own site reports finished deals, not links
        if (!own && !done && !wantedByLeeds([it.title, ...c.near])) continue;
        if (!done && isRoundup(it) && !moveProof(it, c.near)) continue;
        const stay = own && !done && !!entry?.loanFrom && entry.status === 'here' && mayStay(it, c.near);
        if (inSquad(info.name)) info.known = true;
        const mention = clubFor(it, c.near, { rivals: rivalsAt(state, it.date), own }), club = own || done === 'out' ? mention : (info.club && !leeds(info.club) ? info.club : mention);
        if (!players.some(p => p.id === id)) players.push({ id, dir: done || (stay ? 'stay' : own ? 'out' : 'in'), club: stay ? entry.loanFrom : club, stage: stage(it, c.near, s, done), denied: !done && isDenied(it, c.near), ...(done && { done, loan: /\bloan\b/i.test(it.title) }) });
      }
      if (later && age < 21 * DAY) continue;
      // If two players share a story, the club a signing comes from is not where ours is going.
      for (const p of players) if (p.dir === 'out' && players.some(q => q.dir === 'in' && q.club === p.club)) p.club = null;
      const origin = originOf(it, s); if (origin === s.name) spotOutlets(state, it, now);
      state.reports.push({ title: it.title, url: it.url, source: s.name, origin, date: it.date.toISOString(), category: categorise(it), opinion: isOpinion(it), players });
      urls.add(it.url); added++;
    }
  }
  // Repairs older records made before match opponents were ruled out as buying clubs.
  if (!state.rivalsFixed && state.league?.fixtures) { for (const r of state.reports) { const near = rivalsAt(state, new Date(r.date)); for (const p of r.players) if (p.dir === 'out' && p.club && near.some(x => norm(x).includes(norm(p.club)) || norm(p.club).includes(norm(x)))) p.club = clubFor({ title: r.title }, [], { rivals: near, own: true }); } state.rivalsFixed = true; }
  // Repairs older records: names listed in a roundup headline, and loan players whose story is about staying for good.
  if (!state.roundupsFixed) { for (const r of state.reports) { if (isRoundup(r)) r.players = r.players.filter(p => p.done); for (const p of r.players) { const e = bookEntry(state.players[p.id]?.name ?? p.id); if (p.dir === 'out' && !p.done && e?.loanFrom && e.status === 'here' && mayStay(r, [r.title])) Object.assign(p, { dir: 'stay', club: e.loanFrom }); } } state.roundupsFixed = true; }
  // Second pass, so deals reported in this run change the squad straight away.
  updateSquad(state, { page, wiki: wikiSquad, now, log }); learnResults(state, now); useFoundOutlets(state, now);
  for (const e of Object.values(state.book)) if (e.status !== 'left') e.id = state.lookups[key(e.name)]?.id || e.id;
  // A few lines of each story for the AI summary, only from sites that allow AI. Held in memory, never saved.
  for (const { items } of results) for (const i of items || []) if (i.ai) gist.set(i.url, (i.body || i.desc).slice(0, 700));
  await updateMatchday(state, results.flatMap(r => (r.items || []).map(i => ({ ...i, source: r.s.name }))), { f, now, log });
  await updateLeague(state, { f, now, log }).catch(e => log('✗ League: ' + e.message));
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
  const gist = new Map(); await run(state, { ...opts, gist });
  const view = () => { const now = Date.now(), league = leagueView(state, now), season = seasonView(state, now); return { ...build(state, now), matchday: addDetails(state, matchdayView(state, now), league, now), league, season, window: windowView(season.deals, season.loans, now), record: recordView(state), brief: state.brief ? { at: state.brief.at, overall: state.brief.overall, points: state.brief.points, stories: state.brief.stories } : null }; };
  await writeBrief(state, view(), { gist }).catch(e => console.log('✗ AI summary: ' + e.message));
  await save(STATE, state); await save(OUT, view());
  return state;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const s = await collect(); if (!s.sources.some(x => x.status === 'ok')) { console.error('No source could be read.'); process.exitCode = 1; }
}
