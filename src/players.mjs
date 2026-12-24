// Age, position, club and league record from Wikipedia (text licensed CC BY-SA). Cached, and refreshed weekly.
import { UA } from './feeds.mjs';
import { norm } from './extract.mjs';
const strip = s => s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{(?:nowrap|small)\|([^{}]*)\}\}/gi, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/<[^>]+>/g, ' ').replace(/'{2,}/g, '').replace(/\s+/g, ' ').trim();
export function parseInfobox(text) {
  if (!/\{\{\s*Infobox (?:football|soccer) (?:biography|player)/i.test(text)) return null;
  const raw = {}; for (const m of text.matchAll(/(?:^|\n)\s*\|\s*([a-z_]+\d*)\s*=([^\n]*)/gi)) raw[m[1].toLowerCase()] ??= m[2];
  const d = (raw.birth_date || '').match(/(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})/);
  const cur = strip(raw.currentclub || ''), loan = cur.match(/^(.*?)\s*\(on loan from (.*?)\)/i);
  const num = s => { const m = strip(s || '').match(/\d+/); return m ? +m[0] : null; };
  let i = 0; while (strip(raw['clubs' + (i + 1)] || '')) i++;
  const tidy = s => s.replace(/\b(?:A?\.?F\.?C\.?)$/i, '').trim();
  // The infobox can list a loan after the parent club, so use the row for the current club when there is one.
  const name = n => tidy(strip(raw['clubs' + n]).replace(/^→\s*/, '').replace(/\s*\(loan\)/i, '')), last = i;
  let now = tidy(loan ? loan[1] : cur);
  // No club given: use the row whose years are still open, such as "2021–".
  if (!now) for (let n = last; n; n--) if (/(?:–|-|&ndash;|present)$/i.test(strip(raw['years' + n] || ''))) { now = name(n); break; }
  if (now) for (let n = last; n; n--) if (norm(name(n)) === norm(now)) { i = n; break; }
  return {
    dob: d ? `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}` : null,
    pos: strip(raw.position || '').split(/,|\//).slice(0, 2).map(s => s.trim().toLowerCase()).filter(Boolean).join(', ') || null,
    club: now || (i ? name(i) : null), parent: loan ? tidy(loan[2]) : null,
    stats: i ? { club: name(i), apps: num(raw['caps' + i]), goals: num(raw['goals' + i]) } : null
  };
}
export const ageOn = (dob, now) => { if (!dob) return null; const [y, m, d] = dob.split('-').map(Number), n = new Date(now); return n.getUTCFullYear() - y - (n.getUTCMonth() + 1 < m || (n.getUTCMonth() + 1 === m && n.getUTCDate() < d) ? 1 : 0); };
// One polite request to Wikipedia. If it says to slow down, wait once as long as it asks, then give up until the next run.
export async function wikiApi(params, f = fetch, wait = ms => new Promise(r => setTimeout(r, ms))) {
  const u = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', maxlag: '5', redirects: '1', prop: 'revisions', rvprop: 'content', rvslots: 'main', ...params });
  for (let go = 0; ; go++) {
    const r = await f(u, { headers: { 'user-agent': UA, 'accept-encoding': 'gzip' }, signal: AbortSignal.timeout(30000) });
    if (r.ok) { const j = await r.json(); if (!j.error) return j.query || {}; if (j.error.code !== 'maxlag' || go) throw new Error('Wikipedia: ' + j.error.code); }
    else if ((r.status !== 429 && r.status !== 503) || go) throw new Error('Wikipedia answered ' + r.status);
    await wait(Math.min(60, +r.headers.get('retry-after') || 20) * 1000);
  }
}
const fromPage = (p, now) => {
  const box = parseInfobox(p.revisions?.[0]?.slots?.main?.content || ''), age = box && ageOn(box.dob, now);
  return !box || age === null || age < 15 || age > 38 ? null : { name: p.title.replace(/\s*\(.*\)$/, ''), wiki: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')), ...box };
};
// Many known pages in one request. Returns page name -> player.
export async function lookupPages(titles, f = fetch, now = Date.now()) {
  const out = new Map(), list = [...new Set(titles)];
  for (let i = 0; i < list.length; i += 40) {
    const q = await wikiApi({ titles: list.slice(i, i + 40).join('|'), rvsection: '0' }, f), back = new Map();
    for (const x of [...(q.normalized || []), ...(q.redirects || [])]) back.set(x.to, [...(back.get(x.to) || []), x.from]);
    for (const p of q.pages || []) { const d = fromPage(p, now); if (!d) continue; const names = [p.title]; for (let n = 0; n < names.length && n < 9; n++) names.push(...(back.get(names[n]) || [])); for (const n of names) out.set(n, d); }
  }
  return out;
}
export async function lookup(name, f = fetch, now = Date.now(), leedsPlayer = false) {
  const q = await wikiApi({ generator: 'search', gsrsearch: `${name} footballer`, gsrlimit: '6', rvsection: '0' }, f);
  const want = norm(name).split(' '), found = [];
  for (const p of (q.pages || []).sort((a, b) => a.index - b.index)) {
    const t = norm(p.title.replace(/\s*\(.*\)$/, '')).split(' ');
    if (t.at(-1) !== want.at(-1) || !(t[0].startsWith(want[0].slice(0, 3)) || want[0].startsWith(t[0].slice(0, 3)))) continue;
    const d = fromPage(p, now); if (d) found.push(d);
  }
  // Several footballers can share a name, so for our own players prefer the one listed at Leeds.
  if (leedsPlayer) return found.find(p => /^Leeds United/i.test(p.club || '') || /^Leeds United/i.test(p.parent || '')) ?? (found.length === 1 ? found[0] : null);
  return found[0] ?? null;
}
