// The squad book: who is at the club, out on loan or gone. It updates itself by comparing three things:
//   1. the official squad page, 2. completed deals in the news, 3. Wikipedia's squad section.
// A move counts at once if the club announces it, or if two trusted outlets independently report it as done.
import { norm, squad, alias, baseReliability, setBook } from './extract.mjs';
import { wikiApi } from './players.mjs';
import { club, isUs } from './club.mjs';
const DAY = 864e5, OFFICIAL = club.official, TRUST = 0.8;
const POS = { goalkeeper: 'GK', defender: 'DF', midfielder: 'MF', forward: 'FW' };
export const key = n => norm(alias(n));

export function parseWikiSquad(text) {
  const rows = []; let mode = null, seen = false;
  for (const raw of text.split('\n')) {
    const h = raw.match(/^(={2,5})\s*(.*?)\s*\1\s*$/);
    if (h) { mode = /on loan/i.test(h[2]) ? (seen ? 'loan-out' : null) : /(?:first[- ]team|current) squad|^players$/i.test(h[2]) ? 'here' : null; seen ||= mode === 'here'; continue; }
    if (!mode || !/\{\{\s*(?:fs|football squad) player/i.test(raw)) continue;
    const page = raw.match(/\|\s*name\s*=\s*[^[\n]*\[\[([^\]|#]+)/i)?.[1].trim() || null;
    const line = raw.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--.*?-->/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '');
    const g = k => line.match(new RegExp(`\\|\\s*${k}\\s*=\\s*([^|}]*)`, 'i'))?.[1].trim() || '';
    const name = g('name'), other = g('other'); if (!name) continue;
    const at = other.match(/\bat ([\p{L}\d.&' -]+?)(?: until (.+?))?\)?$/u), from = other.match(/on loan from ([\p{L}\d.&' -]+)/iu);
    rows.push({ name, page, no: /^\d+$/.test(g('no')) ? +g('no') : null, pos: /^(?:GK|DF|MF|FW)$/i.test(g('pos')) ? g('pos').toUpperCase() : null, status: mode, club: mode === 'loan-out' ? at?.[1].trim() || null : null, until: at?.[2]?.trim() || null, loanFrom: mode === 'here' ? from?.[1].trim() || null : null });
  }
  return rows;
}
export async function readWikiSquad(f = fetch, page = squad.wikipedia) {
  const q = await wikiApi({ titles: page }, f), rows = parseWikiSquad(q.pages?.[0]?.revisions?.[0]?.slots?.main?.content || '');
  if (rows.filter(x => x.status === 'here').length < 14) throw new Error('squad section not recognised');
  if (!rows.some(x => x.status === 'loan-out')) rows.note = 'loan section not found. Headings and rows: ' + (q.pages?.[0]?.revisions?.[0]?.slots?.main?.content || '').split('\n').filter(l => /^={2,5}.*(?:loan|squad|player|under|academy)/i.test(l) || (/loan/i.test(l) && /\{\{\s*(?:fs|football)/i.test(l))).slice(0, 14).join(' ¦ ').slice(0, 1500);
  return rows;
}
const starter = now => Object.fromEntries([...squad.squad.map(p => ({ ...p, status: 'here' })), ...squad.onLoan.map(p => ({ ...p, status: 'loan-out' }))]
  .map(p => [key(p.name), { name: p.name, no: p.number ?? null, pos: POS[p.position?.toLowerCase()] ?? null, status: p.status, club: p.club ?? null, until: p.until ?? null, loanFrom: p.loanFrom ?? null, since: now }]));

export function updateSquad(state, { page = null, wiki = null, now = Date.now(), log = () => {} } = {}) {
  const first = !state.book, book = state.book ??= starter(now); state.moves ??= [];
  const P = page && new Map(page.map(n => [key(n), n])), W = wiki && new Map(wiki.map(r => [key(r.name), r]));
  const nice = (k, n) => squad.squad.find(p => key(p.name) === k)?.name ?? W?.get(k)?.name ?? n;
  const change = (k, name, type, status, by, x = {}, date = now) => {
    const e = book[k] ??= { name }; Object.assign(e, { status, club: null, until: null, loanFrom: null, since: now, ...x }); delete e.gone; delete e.gap;
    if (first) return;
    state.moves.unshift({ name: e.name, type, club: x.club ?? x.loanFrom ?? null, date: new Date(date).toISOString(), by }); log(`★ ${e.name}: ${type}${e.club ? ' (' + e.club + ')' : ''}, from ${by.join(' and ')}`);
  };
  // Missing from the squad pages is not proof of leaving: an injured player can be left off. If his own Wikipedia page still names us, he stays.
  const still = (k, e) => { const i = state.players?.[e.id] || Object.values(state.players || {}).find(p => key(p.name) === k); return isUs(i?.club) || isUs(i?.parent); };
  for (const m of [...(state.moves || [])]) { const k = key(m.name), e = book[k]; if (m.type === 'left' && !m.club && e?.status === 'left' && (m.by || []).every(b => /squad page|Wikipedia/.test(b)) && now - new Date(m.date) < 30 * DAY && still(k, e)) { e.status = 'here'; e.club = null; e.since = now; delete e.gone; delete e.gap; state.moves.splice(state.moves.indexOf(m), 1); log(`  ${e.name} put back in the squad: no club has announced him, and his page still says ${club.short}`); } }
  // A loan on the season page that has not run out is better proof than a gap in the squad section.
  const loaned = k => (state.season?.deals || []).find(d => d.type === 'loan-out' && key(d.name) === k && d.until && +new Date(d.until + ' 23:59 UTC') > now);
  for (const m of [...state.moves]) { const k = key(m.name), e = book[k], d = loaned(k); if (d && m.type === 'left' && !m.club && e?.status === 'left' && (m.by || []).every(b => /squad page|Wikipedia/.test(b))) { Object.assign(e, { status: 'loan-out', club: d.club, until: d.until, since: now }); delete e.gone; delete e.gap; state.moves.splice(state.moves.indexOf(m), 1); log(`  ${e.name} is still on loan at ${d.club}, so he has not left`); } }
  // 1. Completed deals in the news.
  const deals = new Map();
  for (const r of state.reports || []) for (const p of r.players) {
    if (!p.done || r.opinion || baseReliability(r.origin) < TRUST || now - new Date(r.date) > 21 * DAY) continue;
    const k = key(state.players?.[p.id]?.name ?? p.id), id = k + '|' + p.done; if (!deals.has(id)) deals.set(id, { k, dir: p.done, name: state.players?.[p.id]?.name ?? p.id, by: new Map(), loan: 0, club: {} });
    const d = deals.get(id), t = +new Date(r.date); d.by.set(r.origin, t); d.last = Math.max(d.last || 0, t); if (p.loan) d.loan++; if (p.club) d.club[p.club] = (d.club[p.club] || 0) + 1;
  }
  for (const d of [...deals.values()].sort((a, b) => a.last - b.last)) {
    const e = book[d.k], by = [...d.by.keys()], club = Object.entries(d.club).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    if (!d.by.has(OFFICIAL) && by.length < 2) continue;
    if (e && !first && d.last <= (e.deal || 0)) continue; // already acted on
    if (d.dir === 'in' && e?.status !== 'here') change(d.k, nice(d.k, d.name), e?.status === 'loan-out' ? 'returned' : 'joined', 'here', by, d.loan ? { loanFrom: club } : {}, d.last);
    if (d.dir === 'out' && e && e.status !== 'left' && !(e.status === 'loan-out' && d.loan)) change(d.k, e.name, d.loan ? 'loaned' : 'left', d.loan ? 'loan-out' : 'left', by, { club }, d.last);
    if (book[d.k]) { book[d.k].deal = d.last; if (!first) book[d.k].news = now; }
  }
  // 2. The official page, unless fresh news has just overtaken it.
  const fresh = e => e.news && now - e.news < 30 * DAY;
  if (P) {
    for (const [k, n] of P) { const e = book[k]; if (!e) change(k, nice(k, n), 'joined', 'here', ['the official squad page'], { loanFrom: W?.get(k)?.loanFrom ?? null }); else if (e.status !== 'here' && !fresh(e)) change(k, e.name, e.status === 'loan-out' ? 'returned' : 'joined', 'here', ['the official squad page']); }
    for (const [k, e] of Object.entries(book)) {
      if (e.status !== 'here' || P.has(k)) { delete e.gone; if (P.has(k)) e.onPage = true; continue; }
      if (fresh(e)) continue;
      const w = W?.get(k); e.gone ??= now;
      if (w?.status === 'loan-out') change(k, e.name, 'loaned', 'loan-out', ['Wikipedia', 'the official squad page'], { club: w.club, until: w.until });
      else if (!still(k, e) && (W ? !w && now - e.gone >= 2 * DAY : now - e.gone >= 7 * DAY && (e.onPage || !e.onWiki))) change(k, e.name, 'left', 'left', ['the official squad page']);
    }
  }
  // 3. Wikipedia fills in numbers, positions and loan clubs. On its own it can end a loan, but never adds a player.
  const loans = W && [...W.values()].some(w => w.status === 'loan-out'); // no loan section found means unreadable, not empty
  if (W) {
    const extra = [...W].filter(([k, w]) => !book[k]).map(([, w]) => w.name + (w.club ? ' at ' + w.club : '')); if (extra.length) log('  On Wikipedia only, not added: ' + extra.join(', '));
    const used = new Set();
    for (const [k, w] of W) { const e = book[k]; if (!e) continue; e.onWiki = true; if (w.page) e.page = w.page; if (w.pos) e.pos = w.pos;
      if (w.status === 'here' && e.status === 'here') { if (w.no) { e.no = w.no; used.add(w.no); } if (w.loanFrom) e.loanFrom = w.loanFrom; }
      if (w.status === 'loan-out' && e.status === 'loan-out') { e.club = w.club || e.club; e.until = w.until || e.until; } }
    for (const [k, e] of Object.entries(book)) {
      if (e.status === 'here' && used.has(e.no) && W.get(k)?.no !== e.no) e.no = null; // number has passed to someone else
      if (!loans || e.status !== 'loan-out' || W.get(k)?.status === 'loan-out' || fresh(e) || (!W.has(k) && loaned(k))) { delete e.gap; continue; }
      e.gap ??= now; if (now - e.gap >= 2 * DAY) { if (W.has(k)) change(k, e.name, 'returned', 'here', ['Wikipedia']); else if (!still(k, e)) change(k, e.name, 'left', 'left', ['Wikipedia']); }
    }
  }
  for (const [n, pos] of Object.entries(squad.positions || {})) if (book[key(n)]) book[key(n)].pos = pos; // corrected by hand where Wikipedia is wrong
  for (const [k, e] of Object.entries(book)) if (e.status === 'left' && now - e.since > 90 * DAY) delete book[k];
  state.moves = state.moves.slice(0, 100); setBook(book); return state;
}
