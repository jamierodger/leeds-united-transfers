// Age, position, club and league record from Wikipedia (text licensed CC BY-SA). Cached, and refreshed weekly.
import { UA } from './feeds.mjs';
import { norm } from './extract.mjs';
const strip = s => s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{(?:nowrap|small)\|([^{}]*)\}\}/gi, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/<[^>]+>/g, ' ').replace(/'{2,}/g, '').replace(/\s+/g, ' ').trim();
// The country he plays for, as a word for the person. Anything not listed falls back to the opening line of his page.
const PEOPLE = Object.fromEntries(`England English|Scotland Scottish|Wales Welsh|Northern Ireland/Northern Irish|Republic of Ireland/Irish|Ireland Irish|France French|Germany German|Spain Spanish|Portugal Portuguese|Italy Italian|Netherlands Dutch|Belgium Belgian|Switzerland Swiss|Austria Austrian|Denmark Danish|Sweden Swedish|Norway Norwegian|Finland Finnish|Iceland Icelandic|Poland Polish|Czech Republic/Czech|Czechia Czech|Slovakia Slovak|Slovenia Slovenian|Croatia Croatian|Serbia Serbian|Bosnia and Herzegovina/Bosnian|Montenegro Montenegrin|North Macedonia/Macedonian|Albania Albanian|Kosovo Kosovan|Greece Greek|Turkey Turkish|Türkiye Turkish|Bulgaria Bulgarian|Romania Romanian|Hungary Hungarian|Ukraine Ukrainian|Russia Russian|Belarus Belarusian|Georgia Georgian|Armenia Armenian|Israel Israeli|Cyprus Cypriot|Luxembourg Luxembourgish|Estonia Estonian|Latvia Latvian|Lithuania Lithuanian|Malta Maltese|Brazil Brazilian|Argentina Argentine|Uruguay Uruguayan|Paraguay Paraguayan|Chile Chilean|Colombia Colombian|Ecuador Ecuadorian|Peru Peruvian|Venezuela Venezuelan|Bolivia Bolivian|Mexico Mexican|United States/American|Canada Canadian|Jamaica Jamaican|Costa Rica/Costa Rican|Panama Panamanian|Honduras Honduran|Haiti Haitian|Trinidad and Tobago/Trinidadian|Curaçao Curaçaoan|Suriname Surinamese|Nigeria Nigerian|Ghana Ghanaian|Ivory Coast/Ivorian|Senegal Senegalese|Mali Malian|Guinea Guinean|Guinea-Bissau/Bissau-Guinean|Gambia Gambian|The Gambia/Gambian|Burkina Faso/Burkinabé|Cameroon Cameroonian|Gabon Gabonese|DR Congo/Congolese|Congo Congolese|Angola Angolan|Cape Verde/Cape Verdean|Morocco Moroccan|Algeria Algerian|Tunisia Tunisian|Egypt Egyptian|South Africa/South African|Zambia Zambian|Zimbabwe Zimbabwean|Sierra Leone/Sierra Leonean|Liberia Liberian|Togo Togolese|Benin Beninese|Equatorial Guinea/Equatorial Guinean|Mozambique Mozambican|Madagascar Malagasy|Comoros Comorian|Japan Japanese|South Korea/South Korean|China Chinese|Australia Australian|New Zealand/New Zealander|Iran Iranian|Iraq Iraqi|Saudi Arabia/Saudi|Uzbekistan Uzbek|Jordan Jordanian|Indonesia Indonesian|Philippines Filipino`.split('|').map(x => { const [c, p] = x.includes('/') ? x.split('/') : x.split(' '); return [c.toLowerCase(), p]; }));
const WORDS = new Set(Object.values(PEOPLE).map(w => w.toLowerCase()));
// His senior country first, as players can be born in one and play for another. Then the opening line, then a youth team.
function nationality(raw, text) {
  const rows = []; for (let n = 1; raw['nationalteam' + n] !== undefined && n < 20; n++) { const t = strip(raw['nationalteam' + n]).replace(/\s*\(.*?\)/g, '').replace(/ national (?:football|soccer) team.*/i, '').trim(); if (t) rows.push(t); }
  const youth = t => /\bU-?\d\d\b|\bunder-?\s?\d\d\b|\bOlympic|\b[BC]$|\bXI\b|futsal/i.test(t), senior = rows.filter(t => !youth(t)).at(-1); if (PEOPLE[senior?.toLowerCase()]) return PEOPLE[senior.toLowerCase()];
  const lead = strip(text.slice(text.search(/\n'''/) + 1).slice(0, 4000)).match(/\b(?:is|was) an? ((?:[\p{Lu}][\p{L}-]+ ?){1,3})(?:former |retired )?(?:international )?(?:professional |association )?(?:foot|soccer)/u)?.[1].trim();
  if (lead && WORDS.has(lead.toLowerCase())) return lead;
  const last = rows.at(-1)?.replace(/\s*\b(?:U-?\d\d|under-?\s?\d\d|Olympic|[BC]|XI).*$/i, '').trim().toLowerCase(); return PEOPLE[last] || null;
}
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
    nat: nationality(raw, text),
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
