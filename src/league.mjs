// The league table, the next game week and the bookmakers' odds.
// Results: Wikipedia (CC BY-SA), filled in and checked against Football-Data.co.uk. Fixture list: openfootball (public domain).
// Odds: Football-Data.co.uk's published odds file. No betting site is read, and none of this goes to the AI.
import { readPage } from './feeds.mjs';
import { wikiApi } from './players.mjs';
import { norm } from './extract.mjs';
import { club, inLeague } from './club.mjs';
const LG = club.league, DIVISIONS = { E0: 'Premier League', E1: 'Championship' }, HOUR = 36e5, DAY = 24 * HOUR, OVER = 2.5 * HOUR;
export const season = now => { const d = new Date(now), y = d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0); return { long: `${y}–${String(y + 1).slice(2)}`, dash: `${y}-${String(y + 1).slice(2)}`, short: String(y).slice(2) + String(y + 1).slice(2) }; };
const LISTED = !club.pages.fixtures; // our fixtures come from the league's list, so it has to say which times are not known yet
const SHORT = { 'Manchester City': 'Man City', 'Manchester United': 'Man Utd', 'Nottingham Forest': 'Nott’m Forest', 'Brighton & Hove Albion': 'Brighton', 'Tottenham Hotspur': 'Tottenham', 'Newcastle United': 'Newcastle', 'West Ham United': 'West Ham', 'Wolverhampton Wanderers': 'Wolves', 'Leeds United': 'Leeds', 'Coventry City': 'Coventry', 'Hull City': 'Hull', 'Ipswich Town': 'Ipswich', 'Leicester City': 'Leicester', 'Preston North End': 'Preston', 'West Bromwich Albion': 'West Brom', 'Queens Park Rangers': 'QPR', 'Birmingham City': 'Birmingham', 'Stoke City': 'Stoke', 'Norwich City': 'Norwich', 'Derby County': 'Derby', 'Swansea City': 'Swansea', 'Cardiff City': 'Cardiff', 'Charlton Athletic': 'Charlton', 'Blackburn Rovers': 'Blackburn', 'Lincoln City': 'Lincoln', 'Bolton Wanderers': 'Bolton' };
if (club.short !== club.us[0]) SHORT[club.name] = club.short;
const ALIAS = { 'man city': 'manchester city', 'man united': 'manchester united', 'man utd': 'manchester united', "nott'm forest": 'nottingham forest', 'nottm forest': 'nottingham forest', spurs: 'tottenham hotspur', wolves: 'wolverhampton wanderers', 'west brom': 'west bromwich albion', qpr: 'queens park rangers', [club.short.toLowerCase()]: club.name };
const tidy = s => norm(String(s).replace(/&/g, ' ').replace(/\band\b/g, ' ').replace(/\b(?:A\.?F\.?C\.?|F\.?C\.?)(?=\s|$)/g, ' ')).replace(/\s+/g, ' ').trim();
// Matches any source's spelling of a club to the table's own code.
export function codeOf(name, names) {
  const n = tidy(ALIAS[String(name).toLowerCase().trim()] || name), all = Object.entries(names).map(([c, v]) => [c, tidy(v)]);
  return all.find(([, v]) => v === n)?.[0] || (n.length > 3 && all.find(([, v]) => v.startsWith(n + ' ') || n.startsWith(v + ' '))?.[0]) || null;
}
// "2026-12-26" and "12:30" on a UK clock, as a UTC time.
export function ukTime(date, time) {
  const t = Date.parse(`${date}T${time || '15:00'}:00Z`), h = +new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hour12: false }), diff = (h - new Date(t).getUTCHours() + 24) % 24;
  return new Date(t - diff * HOUR).toISOString();
}
export function parseWiki(text) {
  const c = text.replace(/<!--[\s\S]*?-->/g, ''), names = {}, results = {}, adjust = {}, zones = {}, labels = {}, i = c.search(/\{\{#invoke:Sports table\|main/i);
  if (i < 0) throw new Error('no table on the page'); const t = c.slice(i);
  for (const [, k, v] of t.matchAll(/\|\s*name_([A-Z0-9]+)\s*=\s*\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g)) names[k] ??= v.trim();
  for (const [, h, a, v] of t.matchAll(/\|\s*match_([A-Z0-9]+)_([A-Z0-9]+)\s*=([^\n]*)/g)) { const s = v.replace(/<ref[\s\S]*?(?:\/>|<\/ref>)/g, '').match(/(?:^|\||\s)(\d{1,2})\s*[–-]\s*(\d{1,2})(?=\]|\s|$)/); if (s) results[h + '_' + a] ??= [+s[1], +s[2]]; }
  for (const [, k, v] of t.matchAll(/\|\s*adjust_points_([A-Z0-9]+)\s*=\s*([−-]?\d+)/g)) adjust[k] ??= +v.replace('−', '-');
  for (const [, p, k] of t.matchAll(/\|\s*result(\d+)\s*=\s*(\w+)/g)) zones[p] ??= k;
  for (const [, k, v] of t.matchAll(/\|\s*text_(\w+)\s*=([^\n]*)/g)) labels[k] ??= /relegat/i.test(v) ? 'down' : /Champions League/i.test(v) ? 'cl' : /Europa League/i.test(v) ? 'el' : /Conference League/i.test(v) ? 'ecl' : /play-?offs?/i.test(v) ? 'po' : /promot/i.test(v) ? 'up' : null;
  for (const p in zones) { zones[p] = labels[zones[p]]; if (!zones[p]) delete zones[p]; }
  if (Object.keys(names).length !== LG.clubs) throw new Error(`found ${Object.keys(names).length} clubs, not ${LG.clubs}`);
  return { names, results, adjust, zones };
}
export function parseCsv(txt, div = LG.csv) {
  const [head, ...rows] = txt.replace(/^\uFEFF/, '').trim().split(/\r?\n/), cols = head.replace(/^[^\w]+/, '').split(',');
  return rows.map(r => { const v = r.split(','); return Object.fromEntries(cols.map((c, i) => [c, v[i] ?? ''])); }).filter(r => r.Div === div && r.HomeTeam);
}
const isoDay = d => { const [a, b, c] = d.split('/'); return `${c.length === 2 ? '20' + c : c}-${b}-${a}`; };
const BOOKS = [['B365', 'Bet365'], ['PP', 'Paddy Power'], ['SKB', 'Sky Bet'], ['BFD', 'Betfred'], ['BV', 'BetVictor']];
export function oddsOf(r) {
  const three = k => ['H', 'D', 'A'].map(x => +r[k + x]), good = o => o.every(x => x > 1 && x < 500), books = BOOKS.map(([k, name]) => ({ name, odds: three(k) })).filter(b => good(b.odds)); if (!books.length) return null;
  // Bookmakers' prices add up to more than 100%. Sharing that out gives the chance they really imply.
  const avg = good(three('Avg')) ? three('Avg') : [0, 1, 2].map(i => books.reduce((s, b) => s + b.odds[i], 0) / books.length), sum = avg.reduce((s, x) => s + 1 / x, 0), raw = avg.map(x => 100 / x / sum), chance = raw.map(Math.floor);
  for (const i of [0, 1, 2].sort((a, b) => raw[b] % 1 - raw[a] % 1).slice(0, 100 - chance.reduce((a, b) => a + b))) chance[i]++;
  return { books, chance };
}
export function tableOf({ names, results, adjust = {}, zones = {} }) {
  const T = Object.fromEntries(Object.entries(names).map(([c, n]) => [c, { code: c, name: SHORT[n] || n, p: 0, w: 0, d: 0, l: 0, f: 0, a: 0, pts: adjust[c] || 0, ...(adjust[c] && { adjust: adjust[c] }) }]));
  for (const [k, [x, y]] of Object.entries(results)) { const [h, a] = k.split('_').map(c => T[c]); if (!h || !a) continue; for (const [t, g, o] of [[h, x, y], [a, y, x]]) { t.p++; t.f += g; t.a += o; if (g > o) { t.w++; t.pts += 3; } else if (g === o) { t.d++; t.pts++; } else t.l++; } }
  const s = Object.values(T).sort((a, b) => b.pts - a.pts || (b.f - b.a) - (a.f - a.a) || b.f - a.f || a.name.localeCompare(b.name)), tied = (a, b) => a && b && a.pts === b.pts && a.f === b.f && a.a === b.a;
  return s.map((t, i) => { let r = i; while (tied(s[r - 1], s[i])) r--; return { pos: r + 1, ...t, gd: t.f - t.a, zone: zones[i + 1] || null }; });
}
// A game week is over once its main block of matches is; one postponed match does not hold it back.
export function nextWeek(fixtures, now) {
  const by = new Map(); for (const x of fixtures) by.set(x.week, [...(by.get(x.week) || []), x]);
  const weeks = [...by].map(([no, m]) => { const t = m.map(x => +new Date(x.date)).sort((a, b) => a - b), mid = t[t.length >> 1]; return { no, m, end: Math.max(...t.filter(x => Math.abs(x - mid) < 5 * DAY)) + OVER }; }).sort((a, b) => a.end - b.end);
  return weeks.find(w => w.end > now) || null;
}
export async function updateLeague(state, { f = fetch, now = Date.now(), log = () => {} } = {}) {
  const S = season(now), L = state.league?.season === S.dash ? state.league : (state.league = { season: S.dash });
  const step = async (name, go) => { try { log(`✓ ${name}: ${await go()}`); } catch (e) { log(`✗ ${name}: ${e.message}. Keeping the last copy`); } };
  await step('League table', async () => {
    const q = await wikiApi({ titles: `${S.long} ${LG.wiki}` }, f), wiki = parseWiki(q.pages?.[0]?.revisions?.[0]?.slots?.main?.content || ''); 
    const n = Object.keys(wiki.results).length, had = LISTED ? L.wikiHad || 0 : Object.keys(L.results || {}).length;
    if (n < had - 3) throw new Error(`only ${n} results, had ${had}`); // someone may have damaged the page
    if (LISTED) { L.wikiHad = n; wiki.results = { ...L.results, ...wiki.results }; } // this page is filled in days late, so results found elsewhere are kept
    Object.assign(L, wiki, { at: now }); return `${n} results`;
  });
  if (!L.names) return;
  await step('Results check', async () => {
    const rows = parseCsv(await readPage(`https://www.football-data.co.uk/mmz4281/${S.short}/${LG.csv}.csv`, f)); let added = 0, fixed = 0; L.played ??= {};
    for (const r of rows) { const h = codeOf(r.HomeTeam, L.names), a = codeOf(r.AwayTeam, L.names); if (!h || !a || !/^\d+$/.test(r.FTHG) || !/^\d+$/.test(r.FTAG)) continue; const k = h + '_' + a, v = [+r.FTHG, +r.FTAG], w = L.results[k]; if (!w) added++; else if (w[0] !== v[0] || w[1] !== v[1]) fixed++; L.results[k] = v; if (r.Referee) (L.refs ??= {})[k] = r.Referee; if (r.Date) L.played[k] = ukTime(isoDay(r.Date), r.Time); }
    return `${rows.length} compared, ${added} added, ${fixed} corrected`;
  });
  await step('Game weeks', async () => {
    const m = JSON.parse(await readPage(`https://raw.githubusercontent.com/openfootball/football.json/master/${S.dash}/${LG.json}.json`, f)).matches, x = m.map(q => ({ week: parseInt(q.round.match(/\d+/)), home: codeOf(q.team1, L.names), away: codeOf(q.team2, L.names), date: ukTime(q.date, q.time), ...(LISTED && !q.time && { tbc: true }) }));
    if (x.length !== LG.matches || x.some(q => !q.home || !q.away || !q.week)) throw new Error('fixture list not recognised'); for (const q of x) { const at = L.played?.[q.home + '_' + q.away]; if (at) { q.date = at; delete q.tbc; } } L.fixtures = x; return `${x.length} fixtures`;
  });
  await step('Odds', async () => {
    const rows = parseCsv(await readPage('https://www.football-data.co.uk/fixtures.csv', f)); L.odds = {}; L.oddsAt = now;
    for (const r of rows) { const h = codeOf(r.HomeTeam, L.names), a = codeOf(r.AwayTeam, L.names); if (!h || !a) continue; const date = ukTime(isoDay(r.Date), r.Time), x = (L.fixtures || []).find(q => q.home === h && q.away === a); if (x) { x.date = date; delete x.tbc; } const o = oddsOf(r); if (o) L.odds[h + '_' + a] = { ...o, date }; }
    return `${Object.keys(L.odds).length} matches`;
  });
  // Past league meetings with this season's clubs. Finished seasons never change, so each file is read once.
  if (L.past?.v !== 2) L.past = { v: 2, done: [], games: [] }; // version 2 also keeps the referee
  const y = +S.dash.slice(0, 4), us0 = codeOf(club.name, L.names), todo = [1, 2, 3, 4, 5, 6].flatMap(n => Object.keys(DIVISIONS).map(d => `${String(y - n).slice(2)}${String(y - n + 1).slice(2)}/${d}`)).filter(k => !L.past.done.includes(k));
  if (todo.length) await step('Past meetings', async () => {
    for (const k of todo) { const rows = parseCsv(await readPage(`https://www.football-data.co.uk/mmz4281/${k}.csv`, f), k.slice(5)); if (rows.length < 300) throw new Error(`${k} looks incomplete`);
      for (const r of rows) { const h = codeOf(r.HomeTeam, L.names), a = codeOf(r.AwayTeam, L.names); if (!h || !a || (h !== us0 && a !== us0) || !/^\d+$/.test(r.FTHG)) continue; const home = h === us0; L.past.games.push({ opp: home ? a : h, date: ukTime(isoDay(r.Date), r.Time), home, us: +(home ? r.FTHG : r.FTAG), them: +(home ? r.FTAG : r.FTHG), comp: DIVISIONS[k.slice(5)], ref: r.Referee || null }); }
      L.past.done.push(k); }
    return `${L.past.games.length} games`;
  });
  // The club's own page has the final word on when we play.
  const us = codeOf(club.name, L.names);
  for (const o of state.matchday?.fixtures || []) { if (!inLeague(o.comp) || o.tbc) continue; const c = codeOf(o.opponent, L.names), x = c && (L.fixtures || []).find(q => q.home === (o.home ? us : c) && q.away === (o.home ? c : us)); if (x) x.date = o.date; }
}
const wdl = (a, b) => a > b ? 'W' : a < b ? 'L' : 'D';
// Every played league game, oldest first.
const gamesOf = L => { const when = Object.fromEntries((L.fixtures || []).map(x => [x.home + '_' + x.away, x])); return Object.entries(L.results).map(([k, s]) => { const [home, away] = k.split('_'); return { home, away, s, date: L.played?.[k] || when[k]?.date || null, week: when[k]?.week }; }).filter(g => g.date).sort((a, b) => a.date.localeCompare(b.date)); };
export function recordOf(games, c, venue) {
  const t = { p: 0, w: 0, d: 0, l: 0, f: 0, a: 0 }; for (const g of games) { if (g[venue] !== c) continue; const [x, y] = venue === 'home' ? g.s : [g.s[1], g.s[0]]; t.p++; t.f += x; t.a += y; t[wdl(x, y).toLowerCase()]++; } return t;
}
export const formOf = (games, c) => games.filter(g => g.home === c || g.away === c).slice(-5).map(g => wdl(...(g.home === c ? g.s : [g.s[1], g.s[0]])));
// Where we stood at the end of each completed game week.
export function journey(L, us, now) {
  const by = new Map(); for (const x of L.fixtures || []) by.set(x.week, [...(by.get(x.week) || []), +new Date(x.date)]);
  const games = gamesOf(L), out = [];
  for (const [week, t] of [...by].sort((a, b) => a[0] - b[0])) {
    t.sort((a, b) => a - b); const mid = t[t.length >> 1], end = Math.max(...t.filter(x => Math.abs(x - mid) < 5 * DAY)) + OVER; if (end > now) continue;
    const upto = games.filter(g => +new Date(g.date) <= end), me = tableOf({ ...L, results: Object.fromEntries(upto.map(g => [g.home + '_' + g.away, g.s])) }).find(x => x.code === us), g = games.find(x => x.week === week && (x.home === us || x.away === us));
    if (!me?.p) continue; out.push({ week, pos: me.pos, pts: me.pts, ...(g && +new Date(g.date) <= end && { opp: SHORT[L.names[g.home === us ? g.away : g.home]] || L.names[g.home === us ? g.away : g.home], home: g.home === us, s: g.home === us ? g.s : [g.s[1], g.s[0]] }) });
  }
  return out;
}
export function leagueView(state, now) {
  const L = state.league; if (!L?.names || !L.results) return null;
  const table = tableOf(L), w = L.fixtures ? nextWeek(L.fixtures, now) : null, n = c => SHORT[L.names[c]] || L.names[c], us = codeOf(club.name, L.names);
  const next = (state.matchday?.fixtures || []).find(x => now - new Date(x.date) < OVER), c = next ? codeOf(next.opponent, L.names) : null, o = c && inLeague(next.comp) && L.odds?.[next.home ? us + '_' + c : c + '_' + us];
  const games = gamesOf(L), cups = state.season?.cups || [], mine = [...games.filter(g => g.home === us || g.away === us).map(g => { const home = g.home === us, [x, y] = home ? g.s : [g.s[1], g.s[0]], opp = home ? g.away : g.home; return { code: opp, opponent: n(opp), date: g.date, home, us: x, them: y, r: wdl(x, y), comp: LG.name }; }), ...cups.map(x => { const code = codeOf(x.opponent, L.names); return { ...x, code, opponent: code ? n(code) : x.opponent }; })].sort((a, b) => b.date.localeCompare(a.date));
  for (const t of table) t.form = formOf(games, t.code);
  const side = (k, venue) => ({ code: k, name: n(k), pos: table.find(t => t.code === k).pos, form: formOf(games, k), venue, rec: recordOf(games, k, venue) });
  const preview = c && { them: side(c, next.home ? 'away' : 'home'), us: side(us, next.home ? 'home' : 'away'), meetings: [...mine.filter(m => m.code === c), ...(L.past?.games || []).filter(m => m.opp === c).map(m => ({ ...m, r: wdl(m.us, m.them) }))].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6).map(({ date, home, us, them, r, comp, pens }) => ({ date, home, us, them, r, comp, ...(pens && { pens }) })) };
  return {
    preview, results: mine.map(({ code, ...m }) => m), journey: journey(L, us, now),
    us, them: c, table, at: new Date(L.at).toISOString(),
    week: w && { no: w.no, matches: w.m.map(x => ({ date: x.date, home: n(x.home), away: n(x.away), us: x.home === us || x.away === us, score: L.results[x.home + '_' + x.away] || null })).sort((a, b) => a.date.localeCompare(b.date) || a.home.localeCompare(b.home)) },
    odds: o && Math.abs(new Date(o.date) - new Date(next.date)) < DAY ? { books: o.books, chance: o.chance, at: new Date(L.oddsAt).toISOString() } : null
  };
}
