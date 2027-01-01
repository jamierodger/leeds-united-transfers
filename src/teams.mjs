// The real team sheets: who started, who came on, who stayed on the bench.
// First choice is the club's own match page. Sky Sports' line-ups page is the check, and the stand-in if the club's page is late.
import { readPage, clean } from './feeds.mjs';
import { norm } from './extract.mjs';
import { matchId, ukDay } from './details.mjs';
import { club } from './club.mjs';
const MIN = 6e4, DAY = 864e5, SITE = club.site, RESULTS = club.pages.results && SITE + club.pages.results, SKY = 'https://www.skysports.com';
export const EARLY = 80 * MIN; // sheets come out 75 minutes before kick-off
export const fullTime = x => (/cup/i.test(x.comp) ? 170 : 120) * MIN; // cup ties can go to extra time and penalties
const good = t => t && t.xi.length === 11 && t.subs.length > 2 && t.subs.length < 16;
const both = teams => teams.length === 2 && teams.every(good) ? teams : null;

// The club's page carries the match data as text inside its scripts.
export function parseClubSheet(html) {
  const text = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map(m => { try { return JSON.parse(m[1]); } catch { return ''; } }).join('');
  const when = kind => new Map([...text.matchAll(new RegExp(`"event":"${kind}","playerId":"(\\w+)","playerName":"[^"]*","playerShirtNumber":\\d+,"minute":"([^"]*)"`, 'g'))].map(m => [m[1], m[2].replace(/[^\d+]/g, '')])), on = when('SubOn'), off = when('SubOff');
  const seen = new Set(), teams = []; let bench = true;
  for (const m of text.matchAll(/\{"id":"(\w+)","firstName":"([^"]*)","lastName":"([^"]*)","shirtNumber":(\d+),"position":"([^"]*)","events":/g)) {
    if (seen.has(m[1])) continue; seen.add(m[1]);
    const sub = m[5] === 'Substitute', p = { name: `${m[2]} ${m[3]}`.trim(), no: +m[4] };
    if (!sub && bench) teams.push({ xi: [], subs: [] }); bench = sub; // a starter after a substitute begins the other team
    const t = teams.at(-1); if (!t) continue;
    if (sub) t.subs.push({ ...p, ...(on.has(m[1]) && { on: on.get(m[1]) }) }); else t.xi.push({ ...p, ...(off.has(m[1]) && { off: off.get(m[1]) }) });
  }
  return both(teams);
}
export function parseSkySheet(html) {
  return both(html.split(/class="sdc-site-team-lineup__col"/).slice(1, 3).map(col => {
    const list = part => part.split(/<dt\b/).slice(1).map(d => {
      const first = clean(d.match(/player-initial"[^>]*title="([^"]*)"/)?.[1] || ''), lastName = clean(d.match(/player-surname">([\s\S]*?)<\/span>/)?.[1] || ''), no = +(d.match(/>\s*(\d+)\s*<\/dt>/)?.[1] || 0);
      const ev = k => d.match(new RegExp(`event-icon--${k}"[\\s\\S]*?event_time"[^>]*>([^<]*)<`))?.[1].replace(/&#x27;/g, '').replace(/[^\d+]/g, ''), on = ev('sub-on'), off = ev('sub-off');
      return lastName && { name: `${first} ${lastName}`.trim(), no, ...(on && { on }), ...(off && { off }) };
    }).filter(Boolean);
    const [xi, subs = ''] = col.split(/player[s]?--subs/); return { xi: list(xi), subs: list(subs) };
  }));
}
// Gives a name from a team sheet the spelling the app uses, so "J Trafford" and "James Trafford" are one person.
export function known(name, squad) {
  const n = norm(name), w = n.split(' '), end = x => norm(x).split(' ').at(-1); if (!n) return name;
  return squad.find(x => norm(x) === n) || (q => q.length === 1 ? q[0] : null)(squad.filter(x => end(x) === w.at(-1) && norm(x)[0] === n[0])) || name;
}
const everyone = t => [...t.xi, ...t.subs].map(p => p.name), sameXi = (a, b) => { const s = t => t.xi.map(p => p.no).sort((x, y) => x - y).join(); return s(a) === s(b); };
// Which of the two teams is ours? The one full of players we know.
export function sides(teams, squad) {
  const hits = t => everyone(t).filter(n => squad.some(s => norm(s) === norm(known(n, squad)))).length, [a, b] = teams, us = hits(a) >= hits(b) ? a : b; if (hits(us) < 6) return null;
  const fix = l => l.map(p => ({ ...p, name: known(p.name, squad) })); return { us: { xi: fix(us.xi), subs: fix(us.subs) }, them: us === a ? b : a };
}
// Finds a match on Sky's list of our results. path is like "hull-city-vs-leeds-united/559619".
export async function skyMatch(x, f) {
  // The results page only shows the current month, so the page for the match's own month is tried too.
  const tag = norm(x.opponent).split(' ').slice(0, 2).join('-'), month = `-scores-fixtures/${ukDay(x.date).slice(0, 7)}-01`; let html = '', at = null;
  for (const p of RESULTS ? ['-results', month] : [month]) { if (at) break; try { html = await readPage(SKY + '/' + club.sky + p, f); } catch (e) { if (p === month) throw e; continue; } at = [...html.matchAll(/\/football\/([a-z0-9-]+-vs-[a-z0-9-]+)\/(\d+)/g)].find(m => { const [h, a] = m[1].split('-vs-'), o = x.home ? a : h; return (x.home ? h : a).startsWith(club.sky.split('-')[0]) && (o.startsWith(tag) || o.startsWith(tag.split('-')[0])); }); }
  return at ? { path: at[1] + '/' + at[2] } : { path: null, seen: [...new Set([...html.matchAll(/href="([^"]*(?:-vs-|middlesbrough)[^"]*)"/g)].map(m => m[1]))].slice(0, 14).join(' ') };
}
export async function updateSheets(state, { f = fetch, now = Date.now(), log = () => {} } = {}) {
  const M = state.matchday; if (!M) return; const S = M.sheets ??= {}, squad = Object.values(state.book).filter(e => e.status === 'here').map(e => e.name);
  for (const x of [...(M.fixtures || []).slice(0, 1), ...(M.before || [M.last])].filter(Boolean)) {
    const ko = +new Date(x.date), id = matchId(x), had = S[id]; if (x.tbc || now < ko - EARLY || now > ko + (M.before ? 14 : 5) * DAY || had?.final || (had?.tries || 0) > 12) continue;
    let page = null, sky = null; const day = ukDay(x.date).replace(/-/g, '');
    try {
      M.pages ??= {}; if (RESULTS && !M.pages[day]) Object.assign(M.pages, matchPages(await readPage(RESULTS, f)));
      if (M.pages[day]) page = parseClubSheet(await readPage(SITE + M.pages[day], f));
    } catch (e) { log(`✗ Team sheet (club): ${e.message}`); }
    try {
      // Before kick-off Sky can still show each side's last line-up, so it only counts once the match has started.
      if (now > ko) { const at = await skyMatch(x, f); if (!at.path) log(`  Sky Sports: no page found for ${x.opponent}. Addresses there: ${at.seen}`); else sky = parseSkySheet(await readPage(`${SKY}/football/${at.path.replace('/', '/teams/')}`, f)); }
    } catch (e) { log(`✗ Team sheet (Sky): ${e.message}`); }
    const a = page && sides(page, squad), b = sky && sides(sky, squad), got = a || b; if (!got) { S[id] = { ...had, tries: (had?.tries || 0) + (now > ko + fullTime(x) ? 1 : 0) }; log(`  Team sheet: not out yet for ${x.opponent}`); continue; }
    const agree = a && b && sameXi(a.us, b.us); if (a && b && !agree) log(`  Team sheets differ for ${x.opponent}: using the club's`);
    // A substitution one site has not shown yet still happened.
    if (agree) for (const p of a.us.subs) p.on ??= b.us.subs.find(q => q.no === p.no)?.on; for (const p of got.us.subs) if (!p.on) delete p.on;
    S[id] = { at: now, final: now > ko + fullTime(x), date: x.date, by: [a && club.official, (agree || !a) && b && 'Sky Sports'].filter(Boolean), us: got.us, them: got.them };
    log(`✓ Team sheet v ${x.opponent}: ${got.us.xi.length} started, ${got.us.subs.filter(p => p.on).length} came on, ${got.us.subs.filter(p => !p.on).length} unused [${S[id].by.join(', ')}]${S[id].final ? '' : ', to be checked again'}`);
  }
  for (const k of Object.keys(S).filter(k => S[k].date).sort((a, b) => S[b].date.localeCompare(S[a].date)).slice(4)) delete S[k];
}
export const matchPages = html => Object.fromEntries([...html.matchAll(/(\/en\/matches\/mens\/[a-z0-9-]+-(20\d{6}))(?=["\\])/g)].map(m => [m[2], m[1]]));
// For the app: our players in four groups. why = what the team news said before that match.
export function sheetView(state, match, squad, why = []) {
  const s = Object.values(state.matchday?.sheets || {}).find(q => q.us && ukDay(q.date) === ukDay(match.date)); if (!s) return null; const inIt = new Set(everyone(s.us).map(norm)), reason = new Map(why.map(p => [norm(p.name), p]));
  return { final: s.final, by: s.by, started: s.us.xi, on: s.us.subs.filter(p => p.on), unused: s.us.subs.filter(p => !p.on), missing: [...squad].filter(n => !inIt.has(norm(n))).map(name => { const r = reason.get(norm(name)); return { name, ...(r && { status: r.status, ...(r.why && { why: r.why }) }) }; }), them: { xi: s.them.xi, subs: s.them.subs } };
}
