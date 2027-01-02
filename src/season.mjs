// The club's season page on Wikipedia (CC BY-SA): confirmed deals, loans and cup results.
import { wikiApi, ageOn } from './players.mjs';
import { norm } from './extract.mjs';
import { season } from './league.mjs';
import { club, looksUs } from './club.mjs';
const DAY = 864e5;
const day = s => { const m = String(s).match(/(\d{1,2}) ([A-Z][a-z]+) (20\d\d)/); return m ? new Date(`${m[1]} ${m[2]} ${m[3]} 12:00 UTC`).toISOString() : null; };
const plain = s => s.replace(/\u0001[^\u0001]*\u0001/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<[^>]+>/g, ' ').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const noTemplates = s => { for (let p; p !== s;) { p = s; s = s.replace(/\{\{[^{}]*\}\}/g, ''); } return s; };
// Reads a wiki table into rows of text, following cells that span several rows or columns.
export function readTable(text) {
  const links = {}, url = s => s.match(/\burl\s*=\s*(https?:\/\/[^\s|}]+)/)?.[1] || '', name = s => s.match(/name\s*=\s*"?([^"/>]+)/)?.[1].trim();
  for (const [, a, b] of text.matchAll(/<ref([^>/]*)>([\s\S]*?)<\/ref>/g)) if (name(a)) links[name(a)] = url(b);
  let t = text.replace(/<ref([^>]*?)\/>|<ref([^>]*)>([\s\S]*?)<\/ref>/g, (_, self, _a, body) => `\u0001${body != null ? url(body) : links[name(self || '')] || ''}\u0001`);
  t = noTemplates(t.replace(/\{\{abbr\|([^|}]*)\|[^}]*\}\}/gi, '$1')); const from = t.indexOf('{|'); if (from < 0) return [];
  const blocks = t.slice(from, t.indexOf('\n|}', from) < 0 ? undefined : t.indexOf('\n|}', from)).split(/\n\|-[^\n]*/).slice(1);
  let heads = null; const rows = [], open = [];
  for (const b of blocks) {
    if (/^\s*!/m.test(b) && !heads) { heads = b.replace(/^\s*!/, '').split(/\n!|!!/).map(h => plain(h.replace(/^\s*(?:[\w-]+\s*=\s*(?:"[^"]*"|[^\s|]+)\s*)+\|/, ''))).filter(Boolean); continue; }
    const cells = b.replace(/^\s*\|/, '').split(/\|\||\n\|/); if (!heads || !b.trim()) continue; const row = [];
    for (let c = 0; c < heads.length;) {
      if (open[c]?.left > 0) { row[c] = open[c].v; open[c++].left--; continue; }
      if (!cells.length) break;
      let v = cells.shift(); const at = v.match(/^\s*((?:(?:rowspan|colspan|style|class|align)\s*=\s*(?:"[^"]*"|[^\s|]+)\s*)+)\|/), n = k => +(at?.[1].match(new RegExp(k + '\\s*=\\s*"?(\\d+)'))?.[1] || 1); if (at) v = v.slice(at[0].length);
      for (let i = 0; i < n('colspan'); i++, c++) { row[c] = v; open[c] = { v, left: n('rowspan') - 1 }; }
    }
    if (row.length) rows.push(Object.fromEntries(heads.map((h, i) => [h, row[i] || ''])));
  }
  return rows;
}
const part = (c, title, level) => { const m = c.match(new RegExp(`^={${level}}\\s*${title}\\s*={${level}}\\s*$`, 'm')); if (!m) return ''; const s = c.slice(m.index + m[0].length), e = s.search(new RegExp(`^={2,${level}}[^=]`, 'm')); return e < 0 ? s : s.slice(0, e); };
// Some clubs' season pages use other headings and columns. Each table is then known by its columns and the heading above it.
export function looseDeals(c) {
  const out = []; let head = [], from = 0;
  for (const m of c.matchAll(/^(={2,5})\s*(.*?)\s*\1\s*$|^\{\|/gm)) {
    if (m[1]) { head = [...head.filter(h => h.n < m[1].length), { n: m[1].length, t: m[2] }]; continue; } if (m.index < from) continue;
    const end = c.indexOf('\n|}', m.index), t = c.slice(m.index, end < 0 ? undefined : end + 3).replace(/\n\|-[^\n]*\n!\s*colspan[^\n]*(?:academy|under-)[\s\S]*?(?=\n\|\}|$)/i, '').replace(/^!\s*colspan\s*=\s*"?\d+"?[^\n]*$/gm, '').replace(/^(\{\|[^\n]*(?:\n\|\+[^\n]*)?)\n+(?=\s*!)/, '$1\n|-\n'), where = head.map(h => h.t).join(' > ') + ' ' + (t.match(/^\|\+(.*)$/m)?.[1] || ''); from = end < 0 ? c.length : end;
    if (/academy|under[- ]?\d|youth|women|friendl/i.test(where)) continue;
    for (const r of readTable(t)) {
      const k = re => Object.keys(r).find(x => re.test(x)), who = k(/^(?:player|name)$/i), to = k(/^(?:to|loaned to|to club|joined|new club|subsequent club)$/i), by = k(/^(?:from|loaned from|from club|previous club)$/i), on = k(/^(?:date|date from|start date|from date)$/i), till = k(/^(?:date to|date until|until|end date|on loan until|loaned until|expires)$/i); if (!who || !on || !(to || by)) continue;
      const loan = /loan/i.test(where) || !!till || /loan/i.test(Object.keys(r).join(' ')), side = to ? 'out' : 'in', name = plain(r[who]), date = day(plain(r[on])), other = plain(r[to || by]), fee = plain(r[k(/^fee$/i)] || ''); if (!name || !date) continue;
      out.push({ name, page: r[who].match(/\[\[(?!File:|Image:)([^\]|#]+)/)?.[1].trim() || null, pos: plain(r[k(/^pos/i)] || ''), type: loan ? 'loan-' + side : side, club: /^(unattached|released|retired|free agent)?$/i.test(other) ? null : other, fee: /released/i.test(fee + other) ? 'Released' : fee || null, date, until: till ? plain(r[till]).match(/\d{1,2} [A-Z][a-z]+ 20\d\d/)?.[0] || null : null, url: Object.values(r).join('').match(/\u0001(https?:[^\u0001]+)\u0001/)?.[1] || null });
    }
  }
  return out;
}
export function parseSeason(text) {
  const c = text.replace(/<!--[\s\S]*?-->/g, ''), deals = [], cups = [];
  for (const [title, type] of [['In', 'in'], ['Out', 'out'], ['Loan in', 'loan-in'], ['Loan out', 'loan-out']]) for (const r of readTable(part(c, title, 3))) {
    const raw = r.Name || '', name = plain(raw), date = day(plain(r.Date || r['Date from'] || '')); if (!name || !date) continue;
    const club = plain(r.From || r.To || ''), fee = plain(r.Fee || ''), pos = plain(r['Pos.'] || '');
    deals.push({ name, page: raw.match(/\[\[([^\]|#]+)/)?.[1].trim() || null, pos, type, club: /^(unattached|released|retired|free agent)?$/i.test(club) ? null : club, fee: /released/i.test(fee + club) ? 'Released' : fee || null, date, until: r['Date to'] ? plain(r['Date to']).match(/\d{1,2} [A-Z][a-z]+ 20\d\d/)?.[0] || null : null, url: Object.values(r).join('').match(/\u0001(https?:[^\u0001]+)\u0001/)?.[1] || null });
  }
  if (!deals.length) deals.push(...looseDeals(c));
  for (const comp of ['FA Cup', 'EFL Cup']) for (const b of part(c, comp, 3).split(/\{\{\s*football box collapsible/i).slice(1)) {
    const f = k => plain(noTemplates(b.match(new RegExp(`\\|\\s*${k}\\s*=([^\\n]*)`))?.[1] || '')), s = f('score').match(/(\d+)\s*[–-]\s*(\d+)/), date = day(f('date')); if (!s || !date) continue;
    const home = looksUs(f('team1')), us = +s[home ? 1 : 2], them = +s[home ? 2 : 1], pens = f('penaltyscore').match(/(\d+)\s*[–-]\s*(\d+)/);
    cups.push({ comp, round: f('round'), date, home, opponent: f(home ? 'team2' : 'team1'), us, them, r: us > them ? 'W' : us < them ? 'L' : 'D', ...(pens && { pens: home ? [+pens[1], +pens[2]] : [+pens[2], +pens[1]] }) });
  }
  if (deals.length < 5) throw new Error(`only ${deals.length} deals found. Headings and columns: ` + [...c.matchAll(/^={2,5}.*=+\s*$|^!.*$/gm)].map(m => m[0].trim()).filter((x, i, a) => a.indexOf(x) === i).join(' ¦ ').slice(0, 700) + ' First table: ' + JSON.stringify(part(c, '(?:In|Transfers in|Incoming)', 3).slice(0, 1500)));
  return { deals, cups };
}
export async function updateSeason(state, { f = fetch, now = Date.now(), log = () => {} } = {}) {
  const S = season(now); if (state.season?.season !== S.dash) state.season = { season: S.dash, deals: [], cups: [] };
  try {
    const q = await wikiApi({ titles: `${S.long} ${club.wikiSeason}` }, f), got = parseSeason(q.pages?.[0]?.revisions?.[0]?.slots?.main?.content || '');
    if (got.deals.length < state.season.deals.length - 3) throw new Error(`only ${got.deals.length} deals, had ${state.season.deals.length}`);
    Object.assign(state.season, got, { at: now }); log(`✓ Season page: ${got.deals.length} deals, ${got.cups.length} cup results`);
  } catch (e) { log(`✗ Season page: ${e.message}. Keeping the last copy`); }
}
export const loansOut = (state, now) => (state.season?.deals || []).filter(d => d.type === 'loan-out' && (!d.until || +new Date(d.until + ' 23:59 UTC') > now) && !Object.values(state.book || {}).some(e => norm(e.name) === norm(d.name) && e.status !== 'loan-out'));
// Our own youngsters out on loan, saved as joining us before the app knew they were ours, are put right. They are coming back or moving on, and not to the club they are already at.
export function mendLoans(state, now, log = () => {}) {
  let n = 0; for (const d of loansOut(state, now)) for (const r of state.reports) for (const p of r.players) if (p.dir === 'in' && !p.done && norm(state.players[p.id]?.name ?? p.id) === norm(d.name)) { p.dir = 'out'; if (p.club && norm(p.club) === norm(d.club)) p.club = null; n++; }
  if (n) log(`✓ ${n} links put right for our own players out on loan`);
}
const KIND = { joined: 'in', left: 'out', loaned: 'loan-out', returned: 'returned' };
export function seasonView(state, now) {
  const deals = (state.season?.deals || []).map(({ page, ...d }) => ({ ...d, by: 'Wikipedia' }));
  // Deals the tracker confirmed itself, until the season page catches up.
  for (const m of state.moves || []) { const type = KIND[m.type]; if (new Date(m.date) > new Date(+season(now).dash.slice(0, 4), 5, 1) && !deals.some(d => norm(d.name) === norm(m.name) && (d.type === type || (type === 'in' && d.type === 'loan-in')) && Math.abs(new Date(d.date) - new Date(m.date)) < 45 * DAY)) deals.push({ name: m.name, type, club: m.club, fee: null, date: m.date, until: null, url: null, by: m.by.join(' and ') }); }
  const info = n => { const id = state.lookups?.[norm(n)]?.id, p = id && state.players?.[id]; return p ? { id, age: ageOn(p.dob, now), nat: p.nat || null, stats: p.stats || null, wiki: p.wiki || null } : {}; };
  const loans = loansOut(state, now).map(d => ({ name: d.name, pos: d.pos, club: d.club, until: d.until, ...info(d.name) }));
  return { deals: deals.sort((a, b) => b.date.localeCompare(a.date)), loans, at: state.season?.at ? new Date(state.season.at).toISOString() : null };
}
