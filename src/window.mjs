// The transfer window hub, and each outlet's track record.
import { readFileSync } from 'node:fs';
import { norm, reliability } from './extract.mjs';
const windows = JSON.parse(readFileSync(new URL('../config/windows.json', import.meta.url))), DAY = 864e5;
export const lastClosed = now => windows.filter(w => +new Date(w.closes) < now).at(-1) || null;
export const pounds = fee => { const m = String(fee || '').match(/£\s*([\d,.]+)\s*(m(?:illion)?\b|k\b)?/i); return m ? Math.round(parseFloat(m[1].replace(/,/g, '')) * (/^m/i.test(m[2] || '') ? 1e6 : /^k/i.test(m[2] || '') ? 1e3 : 1)) : null; };
export function totals(deals) {
  const side = types => { const d = deals.filter(x => types.includes(x.type)), paid = d.filter(x => pounds(x.fee)); return { n: d.length, sum: paid.reduce((s, x) => s + pounds(x.fee), 0), hidden: d.filter(x => /undisclosed/i.test(x.fee || '')).length }; };
  return { spent: side(['in', 'loan-in']), got: side(['out', 'loan-out']) };
}
export function windowView(deals, loans, now) {
  const inside = w => deals.filter(d => new Date(d.date) >= new Date(w.opens) && +new Date(d.date) < +new Date(w.closes) + 2 * DAY && d.type !== 'returned');
  // Shown until two months before the next one opens.
  const i = windows.findIndex((w, k) => +new Date(w.closes) > now || k === windows.length - 1), w = windows[i], prev = windows[i - 1];
  const by = Object.values(Object.groupBy ? Object.groupBy(loans, l => norm(l.name)) : loans.reduce((o, l) => ((o[norm(l.name)] ??= []).push(l), o), {})).map(a => a[0]);
  return { name: w.name, opens: w.opens, closes: w.closes, deals: inside(w), ...totals(inside(w)), prev: prev ? { name: prev.name, ...totals(inside(prev)) } : null,
    ending: by.filter(l => l.until && +new Date(l.until + ' 12:00 UTC') < +new Date(w.closes) + DAY).map(({ name, club, until, id }) => ({ name, club, until, id })).sort((a, b) => new Date(a.until) - new Date(b.until)) };
}
// How often each outlet's Leeds links came true, and how many are still open.
export function recordView(state) {
  const open = {}; const S = state.settled || {};
  for (const r of state.reports || []) for (const p of r.players) if (counts(r, p) && !S[r.origin + '|' + p.id + '|' + p.dir]) (open[r.origin] ??= new Set()).add(p.id + p.dir);
  const names = new Set([...Object.keys(open), ...Object.keys(state.track || {})]);
  return { outlets: [...names].map(n => ({ name: n, right: state.track?.[n]?.right || 0, judged: state.track?.[n]?.n || 0, open: open[n]?.size || 0, rating: Math.round(reliability(n) * 100) })).sort((a, b) => b.judged - a.judged || b.right - a.right || b.open - a.open || b.rating - a.rating), verdicts: (state.verdicts || []).slice(0, 40) };
}
// Only a claim that a player will move counts. Opinion, pundit chat, denials, contract talk, loan players staying for good and the club's own announcements do not.
export const counts = (r, p) => !p.done && p.dir !== 'stay' && !p.denied && !r.opinion && !['chat', 'if'].includes(r.kind) && p.stage !== 'Contract talks' && r.origin !== 'Leeds United (official)';
