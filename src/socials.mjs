// Official Instagram names. The hand-checked list in config/instagram.json comes first. New players are looked up on Wikidata (public domain).
import { config } from './club.mjs';
import { UA } from './feeds.mjs';
import { norm } from './extract.mjs';
const DAY = 864e5, OK = /^[a-z0-9_.]{1,30}$/i, VERIFIED = 'Q28378282';
const list = config('instagram.json'), checked = new Map([...Object.entries(list.players), ...Object.entries(list.named || {}).map(([n, [h]]) => [n, h])].map(([n, h]) => [norm(n), h]));
// One name, or nothing if it is unclear. Old accounts have an end date or a lower rank.
export function handle(claims = {}) {
  const live = (claims.P2003 || []).filter(c => c.rank !== 'deprecated' && !c.qualifiers?.P582 && OK.test(c.mainsnak?.datavalue?.value || ''));
  const best = live.filter(c => c.rank === 'preferred'), pick = best.length ? best : live, sure = pick.filter(c => c.qualifiers?.P1552?.some(q => q.datavalue?.value?.id === VERIFIED));
  return (pick.length === 1 ? pick[0] : sure.length === 1 ? sure[0] : null)?.mainsnak.datavalue.value ?? null;
}
// Wikipedia page titles in, page title -> Instagram name out.
export async function lookupSocials(titles, f = fetch, wait = ms => new Promise(r => setTimeout(r, ms))) {
  const out = new Map(), list = [...new Set(titles)];
  for (let i = 0; i < list.length; i += 40) {
    const u = 'https://www.wikidata.org/w/api.php?' + new URLSearchParams({ action: 'wbgetentities', format: 'json', sites: 'enwiki', titles: list.slice(i, i + 40).join('|'), props: 'claims|sitelinks', sitefilter: 'enwiki' });
    let j; for (let go = 0; ; go++) {
      const r = await f(u, { headers: { 'user-agent': UA, 'accept-encoding': 'gzip' }, signal: AbortSignal.timeout(30000) });
      j = r.ok ? await r.json() : { error: { code: String(r.status) } }; if (!j.error) break;
      if (go || !/^(?:429|503)$/.test(j.error.code)) throw new Error('Wikidata answered ' + j.error.code); // asked to slow down: wait, try once more, then leave it for tomorrow
      await wait(Math.min(30, +r.headers.get('retry-after') || 10) * 1000);
    }
    for (const e of Object.values(j.entities || {})) if (e.sitelinks?.enwiki) out.set(e.sitelinks.enwiki.title, handle(e.claims));
  }
  return out;
}
// Once a day, for players who are not on the checked list.
export async function updateSocials(state, { f = fetch, now = Date.now(), log = () => {} } = {}) {
  const want = Object.values(state.book || {}).filter(e => e.status !== 'left' && e.page && !checked.has(norm(e.name))).map(e => e.page), ig = state.instagram ??= { at: 0, found: {} };
  if (!want.length || now - ig.at < 20 * 36e5) return;
  try {
    const got = await lookupSocials(want, f); ig.at = now;
    for (const p of want) { if (!got.has(p)) continue; const h = got.get(p); if (!h) delete ig.found[p]; else if (ig.found[p]?.name !== h) ig.found[p] = { name: h, since: now }; }
    log(`✓ Instagram: ${checked.size} checked by hand, ${Object.keys(ig.found).length} more from Wikidata`);
  } catch (e) { log(`✗ Instagram names: ${e.message}`); }
}
// Anyone can edit Wikidata, so a name is only used once it has stayed the same for a week.
export const instagramFor = (e, state, now = Date.now()) => { const h = checked.get(norm(e.name)); if (h) return h; const x = state.instagram?.found[e.page]; return x && now - x.since >= 7 * DAY ? x.name : null; };
