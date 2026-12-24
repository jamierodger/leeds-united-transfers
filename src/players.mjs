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
  return {
    dob: d ? `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}` : null,
    pos: strip(raw.position || '').split(/,|\//).slice(0, 2).map(s => s.trim().toLowerCase()).filter(Boolean).join(', ') || null,
    club: tidy(loan ? loan[1] : cur) || null, parent: loan ? tidy(loan[2]) : null,
    stats: i ? { club: tidy(strip(raw['clubs' + i]).replace(/^→\s*/, '').replace(/\s*\(loan\)/i, '')), apps: num(raw['caps' + i]), goals: num(raw['goals' + i]) } : null
  };
}
export const ageOn = (dob, now) => { if (!dob) return null; const [y, m, d] = dob.split('-').map(Number), n = new Date(now); return n.getUTCFullYear() - y - (n.getUTCMonth() + 1 < m || (n.getUTCMonth() + 1 === m && n.getUTCDate() < d) ? 1 : 0); };
export async function lookup(name, f = fetch, now = Date.now(), leedsPlayer = false) {
  const u = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: `${name} footballer`, gsrlimit: '6', prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0', redirects: '1' });
  const r = await f(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('Wikipedia answered ' + r.status);
  const j = await r.json(); if (j.error) throw new Error('Wikipedia: ' + j.error.code);
  const want = norm(name).split(' '), found = [];
  for (const p of (j.query?.pages || []).sort((a, b) => a.index - b.index)) {
    const title = p.title.replace(/\s*\(.*\)$/, ''), t = norm(title).split(' ');
    const same = t.at(-1) === want.at(-1) && (t[0].startsWith(want[0].slice(0, 3)) || want[0].startsWith(t[0].slice(0, 3)));
    if (!same) continue;
    const box = parseInfobox(p.revisions?.[0]?.slots?.main?.content || '');
    if (!box) continue;
    const age = ageOn(box.dob, now); if (age === null || age < 15 || age > 38) continue;
    found.push({ name: title, wiki: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')), ...box });
  }
  // Several footballers can share a name, so for our own players prefer the one listed at Leeds.
  if (leedsPlayer) return found.find(p => /^Leeds United/i.test(p.club || '') || /^Leeds United/i.test(p.parent || '')) ?? (found.length === 1 ? found[0] : null);
  return found[0] ?? null;
}
