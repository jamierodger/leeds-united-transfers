// Match highlights and the club's own videos. Only official channels are used, and YouTube plays every video itself.
// Videos are found with YouTube's own free service, which needs a key (YOUTUBE_KEY, kept as a GitHub secret). Without one, the hand-picked list in config/videos.json is used.
import { club as us, US, rx, config as own, shared } from './club.mjs';
import { norm } from './extract.mjs';
import { UA } from './feeds.mjs';
const MIN = 6e4, HOUR = 36e5, DAY = 864e5, API = 'https://www.googleapis.com/youtube/v3/', ID = /^[\w-]{11}$/;
export const CONFIG = own('videos.json');
const CLUBS = Object.entries(shared('opponents.json')).filter(([k]) => k[0] !== '_'), LONG = 5 * 60; // under five minutes is not an extended version
const OURS = rx('i')`${US}`;
export const ukDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
export const secs = t => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(t || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null; };
const PLAIN = new Set(['united', 'utd', 'city', 'town', 'fc', 'afc', 'and', 'albion', 'wanderers', 'hotspur', 'county', 'rovers', 'athletic']), ALSO = { spurs: 'spurs|tottenham', tottenham: 'spurs|tottenham', wolves: 'wolves|wolverhampton', qpr: 'qpr|queens park' };
export function names(title, opponent) {
  const t = ` ${norm(title)} `, o = norm(opponent), man = /^man(?:chester)?\s+(city|united|utd)$/.exec(o);
  if (man) return new RegExp(` man(?:chester)? (?:${man[1] === 'city' ? 'city' : 'united|utd'}) `).test(t);
  const w = o.split(' ').filter(x => !PLAIN.has(x)).at(-1) || o; return new RegExp(` (?:${ALSO[w] || w}) `).test(t);
}
export const isHighlights = (title, opponent, own) => OURS.test(title) && /highlights/i.test(title) && !/women|under[- ]?\d|\bu\d\d\b|academy|pre-?season|friendly|classic|throwback|on this day|reaction|preview|every goal|best of|#shorts/i.test(title) && (own || names(title, opponent));
// The opponent's official YouTube channel, from Wikidata. Clubs sometimes post longer highlights of their own.
export async function channelOf(opponent, f = fetch, ask = null) {
  const club = CLUBS.find(([k]) => names(`${us.short} v ${k}`, opponent)); if (!club) return null;
  if (club[1].youtube) return (await ask?.('channels', { part: 'id', forHandle: club[1].youtube }))?.[0]?.id || null; // clubs Wikidata has no channel for
  const r = await f('https://www.wikidata.org/w/api.php?' + new URLSearchParams({ action: 'wbgetentities', format: 'json', sites: 'enwiki', titles: club[1].wiki, props: 'claims' }), { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('Wikidata answered ' + r.status);
  const live = Object.values((await r.json()).entities || {}).flatMap(e => e.claims?.P2397 || []).filter(c => c.rank !== 'deprecated' && !c.qualifiers?.P582), best = live.filter(c => c.rank === 'preferred'), pick = best.length ? best : live;
  const id = pick.length === 1 ? pick[0].mainsnak?.datavalue?.value : null; return /^UC[\w-]{22}$/.test(id || '') ? id : null;
}
// How long to wait before looking again for a video that is still missing.
const wait = age => age < 12 * HOUR ? 20 * MIN : age < 4 * DAY ? 3 * HOUR : Infinity;
// The BBC posts free highlights of every match on its own site. They cannot be shown inside other apps, so the app links to them.
export const isBBC = (it, r) => { const t = it.title + ' ' + (it.desc || ''), late = new Date(it.date) - new Date(r.date); return /^https:\/\/www\.bbc\.co\.uk\/sport\/.*videos?\//.test(it.url) && late > 100 * MIN && late < 15 * HOUR && OURS.test(t) && names(t, r.opponent)
  && /\b(?:wins?|won|victory|defeat(?:s|ed)?|beat(?:s|en)?|draws?|drew|held|points?|loss|lose|thrash)\b/i.test(it.desc || '') && !/\bfans?\b|says?\b|said|reacts?|believes?|thinks|speaks?|pundit|dublin|dion|shearer|murphy|match of the day|interview|analys|women|under-?\d/i.test(t); };
export async function updateVideos(state, results, { items = [], f = fetch, now = Date.now(), key = process.env.YOUTUBE_KEY, log = () => {}, config = CONFIG } = {}) {
  const v = state.videos ??= { matches: {}, info: {}, club: [] }, recent = results.filter(r => r.us != null && now - new Date(r.date) < 28 * DAY && now - new Date(r.date) > 105 * MIN).slice(0, 5);
  for (const r of recent) { const m = v.matches[ukDay(r.date)] ??= { ids: {}, tried: {} }; m.ids = { ...config.found?.[ukDay(r.date)], ...m.ids }; }
  for (const r of recent) { const m = v.matches[ukDay(r.date)], hit = items.find(i => isBBC(i, r)); if (hit) m.bbc = hit.url.split('?')[0]; }
  const keep = new Set(recent.map(r => ukDay(r.date))); for (const d of Object.keys(v.matches)) if (!keep.has(d)) delete v.matches[d];
  if (!key) { v.key = false; v.club = []; v.info = {}; log(`  Videos: no key, ${recent.length} matches from the list`); return; }
  // The key goes in a header, so it can never show up in an address or a log.
  const ask = async (path, q, whole) => { const r = await f(API + path + '?' + new URLSearchParams(q), { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(20000) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`YouTube answered ${r.status}${j.error?.errors?.[0]?.reason ? ' ' + j.error.errors[0].reason : ''}`); return whole ? j : j.items || []; };
  try {
    // A channel's uploads, or a playlist. Costs far less than a search, and misses nothing.
    const listed = async (list, page) => (await ask('playlistItems', { part: 'snippet,contentDetails', playlistId: list, maxResults: 50, ...(page && { pageToken: page }) }, true)), tidy = l => l.map(i => ({ id: i.contentDetails.videoId, title: i.snippet.title, date: i.contentDetails.videoPublishedAt || i.snippet.publishedAt, ch: i.snippet.videoOwnerChannelId })).filter(i => ID.test(i.id));
    const uploads = async (ch, since) => { const out = []; let page; for (let n = 0; n < 6; n++) { const j = await listed(ch.replace(/^UC/, 'UU'), page), got = tidy(j.items || []); out.push(...got); page = j.nextPageToken; if (!page || got.some(i => new Date(i.date) < since)) break; } return out; };
    const mine = (l, r, own) => l.find(i => new Date(i.date) > new Date(r.date) && new Date(i.date) - new Date(r.date) < 6 * DAY && isHighlights(i.title, r.opponent, own) && (!own || /extended/i.test(i.title)));
    const up = tidy((await listed(config.club.channel.replace(/^UC/, 'UU'))).items || []);
    for (const s of ['sky', 'nbc']) if (config.sources[s]?.playlist && recent.some(r => !v.matches[ukDay(r.date)].ids[s])) { const l = tidy((await listed(config.sources[s].playlist).catch(() => ({}))).items || []).filter(i => i.ch === config.sources[s].channel); for (const r of recent) { const hit = mine(l, r); if (hit) v.matches[ukDay(r.date)].ids[s] ??= hit.id; } }
    // A club that posts a short and a long version of each match has both, one from each pile.
    const both = !!config.sources.ext, isLong = i => /extended/i.test(i.title), src = [...Object.keys(config.sources), ...(config.long.includes('them') ? ['them'] : [])].filter(s => s !== 'club' && s !== 'ext');
    for (const r of recent) { const m = v.matches[ukDay(r.date)], hit = mine(both ? up.filter(i => !isLong(i)) : up, r), ext = both && mine(up.filter(isLong), r); if (hit) m.ids.club = hit.id; if (ext) m.ids.ext = ext.id; }
    v.club = up.slice(0, 30);
    let n = 0; for (const r of recent) for (const s of src) {
      const m = v.matches[ukDay(r.date)], age = now - new Date(r.date), last = m.tried[s]; if (m.ids[s] || last && now - last < wait(age) || n >= 8) continue; n++; m.tried[s] = now;
      const ch = s !== 'them' ? config.sources[s].channel : (v.channels ??= {})[r.opponent] ??= await channelOf(r.opponent, f, ask).catch(() => null); if (!ch) continue;
      if (age < 4 * DAY) { const got = await uploads(ch, new Date(r.date)).catch(e => (log(`  Videos: ${s} ${e.message}`), [])), hit = mine(config.sources[s]?.extended ? got.filter(isLong) : got, r, s === 'them'); if (hit) m.ids[s] = hit.id; continue; } // search often leaves out new videos
      const found = await ask('search', { part: 'snippet', type: 'video', channelId: ch, q: `${us.short} ${r.opponent} highlights`, publishedAfter: new Date(r.date).toISOString().replace(/\.\d+/, ''), publishedBefore: new Date(+new Date(r.date) + 6 * DAY).toISOString().replace(/\.\d+/, ''), maxResults: 10 });
      const hit = found.find(i => i.snippet.channelId === ch && (s !== 'them' && !config.sources[s]?.extended || /extended/i.test(i.snippet.title)) && isHighlights(i.snippet.title.replace(/&amp;/g, '&').replace(/&#39;/g, '’'), r.opponent, s === 'them')); if (hit) m.ids[s] = hit.id.videoId;
    }
    // Length, whether it may be shown in other apps, and whether it plays in the UK. Checked again each day, so anything taken down goes.
    const want = [...new Set([...Object.values(v.matches).flatMap(m => Object.values(m.ids).filter(i => ID.test(i))), ...v.club.map(i => i.id)])], stale = want.filter(i => !(now - v.info[i]?.at < 20 * HOUR));
    for (let i = 0; i < stale.length; i += 50) { const part = stale.slice(i, i + 50), got = new Map((await ask('videos', { part: 'contentDetails,status', id: part.join(',') })).map(x => [x.id, x]));
      for (const id of part) { const x = got.get(id), z = x?.contentDetails?.regionRestriction; v.info[id] = { at: now, ok: !!x && x.status?.privacyStatus !== 'private', embed: x?.status?.embeddable !== false, secs: secs(x?.contentDetails?.duration), uk: z?.allowed ? z.allowed.includes('GB') : !z?.blocked?.includes('GB') }; } }
    for (const id of Object.keys(v.info)) if (!want.includes(id)) delete v.info[id];
    v.key = true; v.at = now; log(`✓ Videos: ${recent.filter(r => Object.keys(v.matches[ukDay(r.date)].ids).length).length} of ${recent.length} matches, ${v.club.length} from the club`);
  } catch (e) { log(`✗ Videos: ${e.message}. Keeping the last list`); }
}
export function videosView(state, results, config = CONFIG) {
  const v = state.videos; if (!v) return null;
  // Some clubs do not let their videos play in other apps. Those are kept apart, to link to.
  const list = (m, kind, opponent, out = false) => config[kind].filter(s => m.ids[s] && (v.info[m.ids[s]]?.embed === false) === out && v.info[m.ids[s]]?.ok !== false && (kind !== 'long' || s === 'nbc' || (v.info[m.ids[s]] ? v.info[m.ids[s]].secs >= LONG : s === 'them' || config.sources[s]?.extended))).map(s => { const i = v.info[m.ids[s]]; return { id: m.ids[s], by: config.sources[s]?.name || opponent, ...(i?.secs && { secs: i.secs }), ...((i?.uk ?? config.sources[s]?.uk) === false && { uk: false }) }; });
  const matches = results.map(r => ({ r, m: r.us != null && v.matches[ukDay(r.date)] })).filter(x => x.m).map(({ r, m }) => { const short = list(m, 'short'); return { id: ukDay(r.date), date: r.date, opponent: r.opponent, home: r.home, us: r.us, them: r.them, comp: r.comp, short, ...(m.bbc || m.ids.bbc ? { bbc: m.bbc || m.ids.bbc } : {}), out: list(m, 'long', r.opponent, true).filter(x => x.uk !== false), long: list(m, 'long', r.opponent).filter(x => x.id !== short[0]?.id) }; });
  return { matches, club: v.club.filter(i => v.info[i.id]?.ok !== false && v.info[i.id]?.embed !== false && v.info[i.id]?.uk !== false).map(i => ({ ...i, secs: v.info[i.id]?.secs })).filter(i => !(i.secs < 61)).slice(0, 16) };
}
