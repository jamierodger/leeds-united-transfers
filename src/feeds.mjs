// Reads RSS/Atom feeds. Checks each site's robots.txt first and only keeps headline-level data.
import { club, isUs, rx } from './club.mjs';
export const UA = process.env.TRACKER_UA || 'LeedsTransferTracker/0.2 (+https://github.com/jamierodger/leeds-united-transfers; non-commercial fan project)';
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', pound: '£', euro: '€' };
const decodeOnce = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});
export const clean = s => decodeOnce(decodeOnce(String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')))
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|h\d|li|div)>/gi, '. ').replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ').replace(/([.!?])\s*\.(?=\s|$)/g, '$1').trim();
const tag = (x, n) => x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i'))?.[1] ?? '';
export const safeUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

export function parseFeed(xml) {
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) throw new Error('Not a news feed');
  return [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map(([, , x]) => {
    const link = clean(tag(x, 'link')) || clean(x.match(/<link[^>]+href=["']([^"']+)/i)?.[1]);
    return {
      title: clean(tag(x, 'title')), url: safeUrl(link),
      date: new Date(clean(tag(x, 'pubDate') || tag(x, 'published') || tag(x, 'updated') || tag(x, 'dc:date'))),
      desc: clean(tag(x, 'description') || tag(x, 'summary')),
      body: clean(tag(x, 'content:encoded')).slice(0, 5000),
      tags: [...x.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map(m => clean(m[1])).concat(clean(tag(x, 'media:keywords')).split(',')).map(s => s.trim()).filter(Boolean)
    };
  }).filter(i => i.title && i.url && !isNaN(i.date));
}

// Minimal robots.txt check: longest matching rule for User-agent: * wins.
export function robotsAllows(txt, path) {
  let agents = [], inRules = false; const rules = [];
  for (const raw of txt.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2];
    if (k === 'user-agent') { if (inRules) { agents = []; inRules = false; } agents.push(v.toLowerCase()); }
    else if (k === 'allow' || k === 'disallow') { inRules = true; if (agents.includes('*') && v) rules.push([k === 'allow', v]); }
  }
  let best = [true, ''];
  for (const [ok, p] of rules) {
    const re = new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$'));
    if (re.test(path) && (p.length > best[1].length || (p.length === best[1].length && ok))) best = [ok, p];
  }
  return best[0];
}
const PAGE = 'text/html, application/xhtml+xml, application/xml;q=.9, */*;q=.8';
const get = (u, f, accept) => f(u, { headers: { 'user-agent': UA, accept: accept || 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/plain;q=.8' }, signal: AbortSignal.timeout(20000) });
// Some publishers send automatic readers to a paid service. That is a no, so the page is left alone.
const paid = r => { if (/^tollbit\./.test(r.url ? new URL(r.url).hostname : '')) throw new Error('Site asks automatic readers to pay'); };
async function checkRobots(u, f) {
  const r = await get(u.origin + '/robots.txt', f).catch(() => null), txt = r?.ok ? await r.text() : '';
  if (txt && !robotsAllows(txt, u.pathname + u.search)) throw new Error('Site asks not to be read automatically');
  return aiWelcome(txt);
}
// Many sites tell AI tools to stay out. Their articles are never sent to the AI summary: only the headline that the app shows anyway.
export function aiWelcome(txt) {
  let on = false, last = false; const block = /^(?:gptbot|claudebot|anthropic-ai|claude-web|ccbot|google-extended|applebot-extended|perplexitybot|bytespider|cohere-ai|meta-externalagent)$/i;
  for (const raw of txt.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/); if (!m) continue; const k = m[1].toLowerCase();
    if (k === 'content-signal' && /ai-(?:input|train)\s*=\s*no/i.test(m[2])) return false;
    if (k === 'user-agent') { if (!last) on = false; if (block.test(m[2])) on = true; last = true; } else { last = false; if (k === 'disallow' && on && m[2] === '/') return false; }
  }
  return true;
}
export async function readPage(url, f = fetch) {
  await checkRobots(new URL(url), f);
  const r = await get(url, f, PAGE); paid(r); if (!r.ok) throw new Error(`Site answered ${r.status}`);
  return r.text();
}
export async function readFeed(src, f = fetch, { seen = new Set(), now = Date.now() } = {}) {
  const ai = await checkRobots(new URL(src.feed), f);
  const res = await get(src.feed, f); paid(res);
  if (!res.ok) throw new Error(`Site answered ${res.status}`);
  const text = await res.text();
  const items = src.type === 'sitemap' ? await readSitemap(text, f, seen, now, src.paths) : src.type === 'list' ? await readList(text, f, seen, src) : parseFeed(text); for (const i of items) i.ai = ai; return items;
}

const TITLE_END = rx('i')`\s*[|–-]\s*${club.titleEnd}\s*$`;
// For a site with no feed: find recently changed articles in its sitemap, then read each new one's headline and date.
const meta = (h, k) => { for (const [t] of h.matchAll(/<meta\b[^>]*>/gi)) if (new RegExp(`(?:property|name)=["']${k}["']`, 'i').test(t)) return clean(t.match(/content="([^"]*)"|content='([^']*)'/i)?.slice(1).find(x => x !== undefined)); return ''; };
// A plain date shown on the page, such as "23 Dec 26".
const printed = h => { const m = h.match(/>\s*(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{2})\s*</); return m ? `${m[1]} ${m[2]} 20${m[3]} 12:00 UTC` : null; };
// Some sites give every page the club's own name as its title. The real headline is somewhere in the page's data, and matches the end of its address. If not, the address itself is used.
const letters = s => String(s).normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
function realTitle(html, url) {
  const end = decodeURIComponent(new URL(url).pathname).replace(/\/$/, '').split('/').pop(), want = letters(end); if (!want) return '';
  for (const [, t] of html.matchAll(/\\?"(?:headline|title|name|heading)\\?"\s*:\s*\\?"((?:[^"\\]|\\[^"])+?)\\?"/gi)) { const c = clean(t.replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))); if (letters(c) === want) return c; }
  return end.replace(/-+$/, '').replace(/---+/g, ' | ').replace(/--/g, ': ').replace(/-/g, ' ').replace(/(^|[\s|])(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
}
export function parseArticle(html, url) {
  let title = (meta(html, 'og:title') || clean(tag(html, 'h1')) || clean(tag(html, 'title'))).replace(TITLE_END, '');
  const made = isUs(title.replace(/ F\.?C\.?$/, '')) || /^(?:news|home)$/i.test(title); if (made) title = realTitle(html, url); // one word, such as "Ticket", is no headline
  const date = new Date(meta(html, 'article:published_time') || html.match(/\\?"datePublished\\?"\s*:\s*\\?"([^"\\]+)/)?.[1] || printed(html) || NaN);
  const day = isNaN(date) && new URL(url).pathname.match(/\/(20\d\d)\/([a-z]{3})[a-z]*\/(\d\d)\//i); if (day) date.setTime(Date.parse(`${day[3]} ${day[2]} ${day[1]} 12:00 UTC`)); // the day is in the address
  return { ...(made && !/\s/.test(title) && { skip: true }), title, url, date, desc: meta(html, 'og:description') || meta(html, 'description'), body: '', tags: [] };
}
export async function readSitemap(xml, f, seen, now, paths = '/en/news/[^/]+/?$') {
  if (!/<urlset[\s>]/i.test(xml)) throw new Error('Not a sitemap');
  const fits = new RegExp(paths), twice = new Set();
  const list = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)].map(([, x]) => ({ url: safeUrl(clean(tag(x, 'loc'))), mod: new Date(clean(tag(x, 'lastmod'))) }))
    .filter(x => x.url && fits.test(x.url) && !twice.has(x.url) && twice.add(x.url) && now - x.mod < 14 * 864e5 && !seen.has(x.url)).sort((a, b) => b.mod - a.mod).slice(0, 20);
  const out = [], dead = [], why = []; let failed = 0;
  for (const x of list) {
    const r = await get(x.url, f).catch(e => { why.push(e.name === 'TimeoutError' ? 'timed out' : 'no answer'); return null; });
    // A page taken down, or one that redirects to nowhere, can stay in the sitemap. It is set aside for good, so one dead page does not make the whole site look broken. A very new one may just not be up yet.
    if (r && (r.status === 404 || r.status === 410 || (r.status >= 300 && r.status < 400))) { why.push(r.status); if (now - x.mod > 6 * 36e5) dead.push({ skip: true, title: '', url: x.url, date: new Date(now), desc: '', body: '', tags: [] }); continue; }
    if (!r?.ok) { if (r) why.push(r.status); failed++; continue; }
    const a = parseArticle(await r.text(), x.url); if (!a.title) { why.push('no headline'); failed++; continue; }
    if (isNaN(a.date)) a.date = now - x.mod < 864e5 && x.mod.toISOString().endsWith('T00:00:00.000Z') ? new Date(now) : x.mod; // no publish date on the page, so use when it last changed. Some sites give only the day
    if (+a.date > now) a.date = new Date(now); out.push(a);
  }
  if (!out.length && dead.length > 2) { failed += dead.length; dead.length = 0; } // several at once, and nothing opened: more like a refusal, so nothing is set aside
  if (list.length && failed === list.length) throw new Error(`Articles could not be read (${[...new Set(why)].join(', ')}, ${failed} new)`);
  return [...out, ...dead];
}

// For a site whose news page lists its stories but has no feed: read each new story's headline and date. paths says which links are stories.
export async function readList(html, f, seen, src) {
  const all = [...new Set([...html.matchAll(new RegExp(src.paths, 'g'))].map(m => new URL(m[0], src.feed).href))]; if (!all.length) throw new Error('No stories found on the page');
  const out = [], list = all.filter(u => !seen.has(u)).slice(0, 10); let failed = 0;
  for (const u of list) { const r = await get(u, f, PAGE).catch(() => null), a = r?.ok && parseArticle(await r.text(), u); if (a?.title && !isNaN(a.date)) out.push(a); else failed++; }
  if (list.length && failed === list.length) throw new Error('Stories could not be read');
  return out;
}

// If a feed has moved, look for the new address on the site's own page (same site only).
export async function findFeed(src, f = fetch) {
  const html = await readPage(src.site, f), host = new URL(src.site).hostname.replace(/^www\./, '');
  for (const [t] of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/application\/(?:rss|atom)\+xml/i.test(t) || /comments/i.test(t)) continue;
    const u = safeUrl(new URL(clean(t.match(/href=["']([^"']+)/i)?.[1]), src.site)); if (u && new URL(u).hostname.endsWith(host) && u !== src.feed) return u;
  }
  return null;
}
