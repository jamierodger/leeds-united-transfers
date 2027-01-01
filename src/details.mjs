// Match details: UK TV channels and the match officials. Read with fixed rules, never AI.
// Officials: the league's own list first (the Premier League's or the EFL's), then the club's article, then a trusted outlet's. TV: one listings page, read every six hours.
import { sheetView } from './teams.mjs';
import { reportView } from './report.mjs';
import { readPage, clean } from './feeds.mjs';
import { norm, slug } from './extract.mjs';
import { articleOf, weighNews } from './matchday.mjs';
import { codeOf } from './league.mjs';
import { club, config, inLeague } from './club.mjs';
const HOUR = 36e5, DAY = 24 * HOUR, OVER = 2.5 * HOUR;
const TV = club.tv, REFS = club.league.officials;
// Outlets good enough to name a referee when the league has not, such as for a cup tie.
const TRUSTED = new Set(config('sources.json').feeds.filter(s => s.reliability >= 0.8 && s.id !== 'official').map(s => s.name));
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
export const ukDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
export const matchId = x => ukDay(x.date) + '-' + slug(x.opponent);

export function parseTv(html) {
  const out = [];
  for (const part of html.split(/class="fixture-date">/).slice(1)) {
    const d = clean(part.slice(0, part.indexOf('<'))).match(/(\d{1,2})(?:st|nd|rd|th) ([A-Z][a-z]+) (\d{4})/), m = d && MONTHS.indexOf(d[2].toLowerCase()); if (!d || m < 0) continue;
    const day = `${d[3]}-${String(m + 1).padStart(2, '0')}-${d[1].padStart(2, '0')}`;
    for (const x of part.split(/<div class="fixture">/).slice(1)) {
      const teams = clean(x.match(/fixture__teams">([^<]*)/)?.[1]).split(/ v /); if (teams.length !== 2 || !teams.includes(club.name)) continue; // not the U21s or the women's team
      out.push({ day, channels: [...x.matchAll(/channel-pill"[^>]*>([^<]+)/g)].map(c => clean(c[1])).filter(Boolean) });
    }
  }
  return out;
}
const PERSON = "\\p{Lu}[\\p{L}'’-]+(?: \\p{Lu}[\\p{L}'’-]+){1,2}";
// The Premier League lists each match by its number, followed by the officials.
export function parseOfficials(html) {
  return Object.fromEntries(html.split(/data-match-reference="/).slice(1).map(p => {
    const t = clean(p.slice(p.indexOf('>') + 1)).replace(/\([^)]*\)/g, '').replace(/\s+([:.,])/g, '$1'), get = k => t.match(new RegExp(`(?:^|[.\\s])${k}: ?(${PERSON})`, 'u'))?.[1] || null;
    return [p.match(/^\d+/)?.[0], { referee: get('Referee'), var: t.match(new RegExp(`(?<!Assistant )VAR: ?(${PERSON})`, 'u'))?.[1] || null }];
  }).filter(([id, o]) => id && o.referee));
}
export function clubOfficials(text) {
  const p = new RegExp(`(?:with|as) (${PERSON}) (?:set |due |appointed |selected |chosen )?(?:to (?:take charge|referee|officiate)|taking charge|refereeing|in charge)|\\b(${PERSON}) (?:will|is set to|has been (?:appointed|selected|chosen|named)(?: to)?) (?:take charge|referee|officiate|be in charge|be the (?:man|referee)|as (?:the )?(?:match )?(?:referee|official))|\\b[Rr]eferee:? (${PERSON})`, 'u').exec(text);
  return p ? { referee: p[1] || p[2] || p[3], var: text.match(new RegExp(`(?<!Additional )Video Assistant Referee: ?(${PERSON})`, 'u'))?.[1]?.replace(/ (?:Additional|Assistant|Fourth).*$/, '') || null } : null;
}
// The EFL names every referee on one page a round, under headings such as "Middlesbrough v Preston North End (15:00)". It is part of the page's own data, so line breaks can be written out as \\n.
export function parseEfl(html) {
  const t = clean(html.replace(/\\+n/g, ' ').replace(/\\?u003c/gi, '<').replace(/\\?u003e/gi, '>').replace(/<br\s*\/?>/gi, ' ; ').replace(/<\/(?:h\d|p)>/gi, ' ; ')), out = [];
  for (const m of t.matchAll(new RegExp(`([\\p{Lu}][\\p{L}.&' ]{2,40}?) v ([\\p{Lu}][\\p{L}.&' ]{2,40}?) \\(\\d{1,2}[:.]\\d\\d\\)[\\s;]*Referee: ?(${PERSON})`, 'gu'))) out.push({ home: m[1].trim(), away: m[2].trim(), referee: m[3].trim() });
  return out;
}
// The pages that could cover a match: published in the two weeks before it, newest first.
export const eflPages = (text, date) => [...new Set([...text.matchAll(/\/news\/(20\d\d)\/([a-z]+)\/(\d\d)\/[a-z0-9-]*referee-appointments[a-z0-9-]*/g)].map(m => m[0]))]
  .map(u => { const [, y, m, d] = u.match(/(20\d\d)\/([a-z]+)\/(\d\d)/); return { url: 'https://www.efl.com' + u + '/', at: Date.UTC(+y, MONTHS.indexOf(m), +d) }; })
  .filter(x => +date - x.at > -DAY && +date - x.at < 14 * DAY).sort((a, b) => b.at - a.at).slice(0, 4).map(x => x.url);
// "Rob Jones" and the results file's "R Jones".
export const sameRef = (a, b) => { const x = norm(a || '').split(' '), y = norm(b || '').split(' '); return x.length > 1 && y.length > 1 && x.at(-1) === y.at(-1) && x[0][0] === y[0][0]; };

export async function updateDetails(state, { f = fetch, now = Date.now(), log = () => {} } = {}) {
  const T = state.tv ??= {};
  if (now - (T.at || 0) > 6 * HOUR) try { const list = parseTv(await readPage(TV, f)); if (!list.length) throw new Error(`no ${club.short} matches recognised`); Object.assign(T, { list, at: now }); log(`✓ TV listings: ${list.length} ${club.short} matches`); } catch (e) { log(`✗ TV listings: ${e.message}. Keeping the last copy`); }
  const next = (state.matchday?.fixtures || []).find(x => now - new Date(x.date) < OVER), away = next && new Date(next.date) - now; if (!next || away > 9 * DAY) return;
  const id = matchId(next); if (state.officials?.id !== id) state.officials = { id }; const O = state.officials;
  if (O.referee && now - O.at < 6 * HOUR) return; // appointments can change, so look again a few times a day
  if (REFS?.efl && !O.referee && now - (O.tried || 0) < 2 * HOUR) return;
  let got = null; const L = state.league, us = L?.names && codeOf(club.name, L.names), them = us && codeOf(next.opponent, L.names);
  if (REFS?.efl && inLeague(next.comp) && them) try {
    O.tried = now; const text = (await Promise.allSettled(REFS.efl.map(u => readPage(u, f)))).map(r => r.value || '').join(' '); if (!text.trim()) throw new Error('no page could be read');
    for (const url of eflPages(text, new Date(next.date))) { const x = parseEfl(await readPage(url, f)).find(x => codeOf(x.home, L.names) === (next.home ? us : them) && codeOf(x.away, L.names) === (next.home ? them : us)); if (x) { got = { referee: x.referee, var: null, by: 'EFL', url }; break; } }
  } catch (e) { log(`✗ Match officials (EFL): ${e.message}`); }
  if (typeof REFS === 'string' && inLeague(next.comp) && them) try {
    const week = (L.fixtures || []).find(q => q.home === (next.home ? us : them) && q.away === (next.home ? them : us))?.week;
    O.page ??= [...(await readPage(REFS, f)).matchAll(/<loc>([^<]+)/g)].map(m => m[1]).find(u => /officials/.test(u) && new RegExp(`matchweek-${week}(?!\\d)`).test(u)) || undefined;
    if (O.page) {
      const all = parseOfficials(await readPage(O.page, f));
      if (!all[O.ref]) { delete O.ref; for (const k of Object.keys(all)) { const t = (await readPage('https://www.premierleague.com/en/match/' + k, f)).match(/<title>([^<]*)/)?.[1] || ''; if (t.includes(club.name)) { O.ref = k; break; } } }
      if (all[O.ref]) got = { ...all[O.ref], by: 'Premier League', url: O.page };
    }
  } catch (e) { log(`✗ Match officials (Premier League): ${e.message}`); }
  if (!got && !/^(?:Premier League|EFL)$/.test(O.by)) for (const r of (state.reports || []).filter(r => (r.source === club.official ? /official|referee/i : TRUSTED.has(r.source) ? /\breferee\b.*\b(?:confirmed|named|appointed|announced|revealed)|\b(?:confirmed|named|appointed|announced|revealed)\b.*\breferee\b|match officials/i : /^$/).test(r.title) && new Date(next.date) - new Date(r.date) < 8 * DAY && new Date(r.date) < new Date(next.date)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2)) try {
    const text = articleOf(await readPage(r.url, f)).paras.join(' '); if (!norm(text).includes(norm(next.opponent).split(' ')[0])) continue;
    const o = clubOfficials(text); if (o) { got = { ...o, by: r.source, url: r.url }; break; }
  } catch (e) { log(`✗ Match officials (news): ${e.message}`); }
  if (got) { Object.assign(O, got, { at: now }); log(`✓ Match officials: ${got.referee}${got.var ? ', VAR ' + got.var : ''} [${got.by}]`); } else log('  Match officials: not announced yet');
}
// Adds the details to the match day data, and the last match, which fans can vote on.
export function addDetails(state, md, league, now) {
  if (!md) return md;
  const tv = x => { const l = state.tv?.list?.find(q => q.day === ukDay(x.date)); return { id: matchId(x), ...(l && { tv: l.channels }) }; };
  md.fixtures = md.fixtures.map(x => ({ ...x, ...tv(x) })); if (md.next) md.next = md.fixtures[0];
  md.tvAt = state.tv?.at ? new Date(state.tv.at).toISOString() : null;
  const O = state.officials;
  if (md.next && O?.id === md.next.id && O.referee) {
    const L = state.league, us = L?.names && codeOf(club.name, L.names), g = [...(L?.past?.games || []), ...Object.entries(L?.refs || {}).flatMap(([k, ref]) => { const [h, a] = k.split('_'), s = L.results?.[k]; return s && (h === us || a === us) ? [{ ref, us: s[h === us ? 0 : 1], them: s[h === us ? 1 : 0] }] : []; })].filter(x => sameRef(O.referee, x.ref));
    md.officials = { referee: O.referee, var: O.var, by: O.by, url: O.url, [club.id]: g.length ? { p: g.length, w: g.filter(x => x.us > x.them).length, d: g.filter(x => x.us === x.them).length, l: g.filter(x => x.us < x.them).length } : null };
  }
  const res = league?.results || [], scored = x => { const r = res.find(q => ukDay(q.date) === ukDay(x.date)); return r ? { ...x, us: r.us, them: r.them } : x; };
  let last = state.matchday.last && +new Date(state.matchday.last.date) < now ? scored(state.matchday.last) : null;
  if (last && last.us == null && now - new Date(last.date) > 2 * DAY) last = null; // called off
  if (!last || (res[0] && ukDay(res[0].date) > ukDay(last.date))) last = res[0] || null;
  // While a match is being played, the last one is still the one before it.
  if (last && now - new Date(last.date) < 105 * 6e4) { const q = Object.values(state.matchday.reports || {}).filter(r => r.match && r.date < last.date).sort((a, b) => b.date.localeCompare(a.date))[0]; if (q) last = scored(q.match); }
  md.last = last ? { id: matchId(last), opponent: last.opponent, home: last.home, date: last.date, comp: last.comp, us: last.us ?? null, them: last.them ?? null } : null;
  // Who played, for man of the match and for checking the team news.
  const ours = Object.values(state.book || {}).filter(e => e.status === 'here').map(e => e.name);
  for (const x of [md.last, md.next]) if (x) { const sheet = sheetView(state, x, ours, x === md.next ? md[club.id]?.players ?? [] : weighNews(state, club.id, club.name, +new Date(x.date)).players); if (sheet) x.sheet = sheet; }
  // Sky has the score sooner than the league's results do.
  if (md.last) { const s = state.matchday.reports?.[md.last.id]?.score; if (md.last.us == null && s) [md.last.us, md.last.them] = s; const r = reportView(state, md.last, league); if (r) md.last.report = r; }
  return md;
}
