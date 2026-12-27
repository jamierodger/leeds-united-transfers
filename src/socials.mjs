// Official Instagram and X names, from Wikidata (public domain). Checked with the player details, once a day.
import { UA } from './feeds.mjs';
const OK = { ig: /^[a-z0-9_.]{1,30}$/i, x: /^[a-z0-9_]{1,15}$/i }, PROP = { ig: 'P2003', x: 'P2002' }, VERIFIED = 'Q28378282';
// One name per site, or nothing if it is unclear. Old accounts have an end date or a lower rank.
export function handles(claims = {}) {
  const out = {};
  for (const [k, p] of Object.entries(PROP)) {
    const live = (claims[p] || []).filter(c => c.rank !== 'deprecated' && !c.qualifiers?.P582 && OK[k].test(c.mainsnak?.datavalue?.value || ''));
    const best = live.filter(c => c.rank === 'preferred'), pick = best.length ? best : live, sure = pick.filter(c => c.qualifiers?.P1552?.some(q => q.datavalue?.value?.id === VERIFIED));
    const one = pick.length === 1 ? pick[0] : sure.length === 1 ? sure[0] : null;
    if (one) out[k] = { name: one.mainsnak.datavalue.value, verified: sure.includes(one) };
  }
  return out;
}
// Wikipedia page titles in, page title -> names out.
export async function lookupSocials(titles, f = fetch, wait = ms => new Promise(r => setTimeout(r, ms))) {
  const out = new Map(), list = [...new Set(titles)];
  for (let i = 0; i < list.length; i += 40) {
    const u = 'https://www.wikidata.org/w/api.php?' + new URLSearchParams({ action: 'wbgetentities', format: 'json', maxlag: '5', sites: 'enwiki', titles: list.slice(i, i + 40).join('|'), props: 'claims|sitelinks', sitefilter: 'enwiki' });
    let j; for (let go = 0; ; go++) {
      const r = await f(u, { headers: { 'user-agent': UA, 'accept-encoding': 'gzip' }, signal: AbortSignal.timeout(30000) });
      j = r.ok ? await r.json() : { error: { code: String(r.status) } }; if (!j.error) break;
      // Asked to slow down: wait, try twice more, then leave it for the next run.
      if (go === 2 || !/^(?:maxlag|429|503)$/.test(j.error.code)) throw new Error('Wikidata answered ' + j.error.code);
      await wait(Math.min(30, +r.headers.get('retry-after') || 10) * 1000);
    }
    for (const e of Object.values(j.entities || {})) if (e.sitelinks?.enwiki) out.set(e.sitelinks.enwiki.title, handles(e.claims));
  }
  return out;
}
