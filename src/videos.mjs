// Match highlights and the club's own videos. Only official channels are used, and YouTube plays every video itself.
// Videos are found with YouTube's own free service, which needs a key (YOUTUBE_KEY, kept as a GitHub secret). Without one, the hand-picked list in config/videos.json is used.
import { readFileSync } from 'node:fs';
import { norm } from './extract.mjs';
const MIN = 6e4, HOUR = 36e5, DAY = 864e5, API = 'https://www.googleapis.com/youtube/v3/', ID = /^[\w-]{11}$/;
export const CONFIG = JSON.parse(readFileSync(new URL('../config/videos.json', import.meta.url), 'utf8'));
export const ukDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
export const secs = t => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(t || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null; };
const PLAIN = new Set(['united', 'utd', 'city', 'town', 'fc', 'afc', 'and', 'albion', 'wanderers', 'hotspur', 'county', 'rovers', 'athletic']), ALSO = { spurs: 'spurs|tottenham', tottenham: 'spurs|tottenham', wolves: 'wolves|wolverhampton', qpr: 'qpr|queens park' };
export function names(title, opponent) {
  const t = ` ${norm(title)} `, o = norm(opponent), man = /^man(?:chester)?\s+(city|united|utd)$/.exec(o);
  if (man) return new RegExp(` man(?:chester)? (?:${man[1] === 'city' ? 'city' : 'united|utd'}) `).test(t);
  const w = o.split(' ').filter(x => !PLAIN.has(x)).at(-1) || o; return new RegExp(` (?:${ALSO[w] || w}) `).test(t);
}
export const isHighlights = (title, opponent) => /leeds/i.test(title) && /highlights/i.test(title) && !/women|under[- ]?\d|\bu\d\d\b|academy|pre-?season|friendly|classic|throwback|on this day|reaction|preview|every goal|best of|#shorts/i.test(title) && names(title, opponent);
// How long to wait before looking again for a video that is still missing.
const wait = age => age < 12 * HOUR ? 20 * MIN : age < 4 * DAY ? 3 * HOUR : Infinity;
export async function updateVideos(state, results, { f = fetch, now = Date.now(), key = process.env.YOUTUBE_KEY, log = () => {}, config = CONFIG } = {}) {
  const v = state.videos ??= { matches: {}, info: {}, club: [] }, recent = results.filter(r => r.us != null && now - new Date(r.date) < 28 * DAY && now - new Date(r.date) > 105 * MIN).slice(0, 5);
  for (const r of recent) { const m = v.matches[ukDay(r.date)] ??= { ids: {}, tried: {} }; m.ids = { ...config.found?.[ukDay(r.date)], ...m.ids }; }
  const keep = new Set(recent.map(r => ukDay(r.date))); for (const d of Object.keys(v.matches)) if (!keep.has(d)) delete v.matches[d];
  if (!key) { v.key = false; v.club = []; v.info = {}; log(`  Videos: no key, ${recent.length} matches from the list`); return; }
  // The key goes in a header, so it can never show up in an address or a log.
  const ask = async (path, q) => { const r = await f(API + path + '?' + new URLSearchParams(q), { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(20000) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`YouTube answered ${r.status}${j.error?.errors?.[0]?.reason ? ' ' + j.error.errors[0].reason : ''}`); return j.items || []; };
  try {
    const up = (await ask('playlistItems', { part: 'snippet,contentDetails', playlistId: config.club.channel.replace(/^UC/, 'UU'), maxResults: 50 })).map(i => ({ id: i.contentDetails.videoId, title: i.snippet.title, date: i.contentDetails.videoPublishedAt || i.snippet.publishedAt })).filter(i => ID.test(i.id));
    for (const r of recent) { const m = v.matches[ukDay(r.date)], hit = up.find(i => new Date(i.date) > new Date(r.date) && new Date(i.date) - new Date(r.date) < 6 * DAY && isHighlights(i.title, r.opponent)); if (hit) m.ids.club = hit.id; }
    v.club = up.slice(0, 30);
    let n = 0; for (const r of recent) for (const s of ['sky', 'nbc']) {
      const m = v.matches[ukDay(r.date)], age = now - new Date(r.date), last = m.tried[s]; if (m.ids[s] || !config.sources[s] || last && now - last < wait(age) || n >= 8) continue; n++; m.tried[s] = now;
      const found = await ask('search', { part: 'snippet', type: 'video', channelId: config.sources[s].channel, q: `Leeds ${r.opponent} highlights`, publishedAfter: new Date(r.date).toISOString().replace(/\.\d+/, ''), publishedBefore: new Date(+new Date(r.date) + 6 * DAY).toISOString().replace(/\.\d+/, ''), maxResults: 10 });
      const hit = found.find(i => i.snippet.channelId === config.sources[s].channel && isHighlights(i.snippet.title.replace(/&amp;/g, '&').replace(/&#39;/g, '’'), r.opponent)); if (hit) m.ids[s] = hit.id.videoId;
    }
    // Length, whether it may be shown in other apps, and whether it plays in the UK. Checked again each day, so anything taken down goes.
    const want = [...new Set([...Object.values(v.matches).flatMap(m => Object.values(m.ids)), ...v.club.map(i => i.id)])], stale = want.filter(i => !(now - v.info[i]?.at < 20 * HOUR));
    for (let i = 0; i < stale.length; i += 50) { const part = stale.slice(i, i + 50), got = new Map((await ask('videos', { part: 'contentDetails,status', id: part.join(',') })).map(x => [x.id, x]));
      for (const id of part) { const x = got.get(id), z = x?.contentDetails?.regionRestriction; v.info[id] = { at: now, ok: !!x && x.status?.embeddable !== false && x.status?.privacyStatus !== 'private', secs: secs(x?.contentDetails?.duration), uk: z?.allowed ? z.allowed.includes('GB') : !z?.blocked?.includes('GB') }; } }
    for (const id of Object.keys(v.info)) if (!want.includes(id)) delete v.info[id];
    v.key = true; v.at = now; log(`✓ Videos: ${recent.filter(r => Object.keys(v.matches[ukDay(r.date)].ids).length).length} of ${recent.length} matches, ${v.club.length} from the club`);
  } catch (e) { log(`✗ Videos: ${e.message}. Keeping the last list`); }
}
export function videosView(state, results, config = CONFIG) {
  const v = state.videos; if (!v) return null;
  const list = (m, kind) => config[kind].filter(s => m.ids[s] && v.info[m.ids[s]]?.ok !== false).map(s => { const i = v.info[m.ids[s]]; return { id: m.ids[s], by: config.sources[s].name, ...(i?.secs && { secs: i.secs }), ...(i?.uk === false && { uk: false }) }; });
  const matches = results.map(r => ({ r, m: r.us != null && v.matches[ukDay(r.date)] })).filter(x => x.m).map(({ r, m }) => { const short = list(m, 'short'); return { id: ukDay(r.date), date: r.date, opponent: r.opponent, home: r.home, us: r.us, them: r.them, comp: r.comp, short, long: list(m, 'long').filter(x => x.id !== short[0]?.id) }; });
  return { matches, club: v.club.filter(i => v.info[i.id]?.ok !== false && v.info[i.id]?.uk !== false).map(i => ({ ...i, secs: v.info[i.id]?.secs })).filter(i => !(i.secs < 61)).slice(0, 16) };
}
