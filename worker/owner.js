// The owner's page: reads feedback and turns on an alert for new messages. Everything here needs the passphrase saved in Cloudflare as a
// secret called OWNER_KEY. Signing in gives the phone a random pass in a cookie the page's own code cannot read. Changing OWNER_KEY signs everyone out.
import { names, newCodeFor, removeName } from './league.js';
import { EC, pushHost, un64 } from './alerts.js';
import { CLUBS, LEEDS } from './clubs.js';
const YEAR = 365 * 864e5, COOKIE = '__Secure-owner', reply = (o, status = 200, h = {}) => Response.json(o, { status, headers: { 'cache-control': 'no-store', ...h } });
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
export const tagOf = env => sha('owner:' + env.OWNER_KEY); // marks alerts as belonging to the current passphrase
const ask = (env, path, body) => env.ALERTS.get(env.ALERTS.idFromName(LEEDS.store)).fetch('https://alerts.local/owner/' + path, { method: 'POST', body: JSON.stringify(body) });
const cookie = (v, age) => ({ 'set-cookie': `${COOKIE}=${v}; Path=/owner; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict` });
// Corrections to how stories are sorted. Read by the collector at /ai/lessons. They hold only a story's address, headline and the fix.
export const SORTS = ['Transfer talk', 'Matches', 'Injuries and team news', 'Players', 'Manager and staff', 'Kits', 'Stadium', 'Ownership and money', 'Women and academy', 'Fans and community', 'Premier League', 'Other club news'];
export async function lessons(env) { return (await env.FEEDBACK.prepare('SELECT url, title, topic, flag, at FROM lessons ORDER BY at DESC LIMIT 500').all().catch(e => { if (/no such table/i.test(e.message)) return { results: [] }; throw e; })).results; }
const fixed = async env => Object.fromEntries((await lessons(env)).slice(0, 100).map(({ url, topic, flag }) => [url, { topic, flag }]));
async function sortStory(env, b) {
  const web = u => { try { return /^https?:$/.test(new URL(u).protocol) && u.length < 600; } catch { return false; } };
  if (typeof b.url !== 'string' || !web(b.url) || typeof b.title !== 'string' || !b.title.trim() || b.title.length > 400 || !(SORTS.includes(b.topic) || ['notlink', 'misleading'].includes(b.flag))) return null;
  await env.FEEDBACK.prepare('CREATE TABLE IF NOT EXISTS lessons (url TEXT PRIMARY KEY, title TEXT, topic TEXT, flag TEXT, at TEXT)').run();
  await env.FEEDBACK.prepare('INSERT INTO lessons (url, title, topic, flag, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(url) DO UPDATE SET topic = COALESCE(excluded.topic, topic), flag = COALESCE(excluded.flag, flag), at = excluded.at').bind(b.url, b.title.trim(), SORTS.includes(b.topic) ? b.topic : null, b.topic ? null : b.flag, new Date().toISOString()).run();
  return { fixed: await fixed(env) };
}
export async function owner(req, env) {
  const u = new URL(req.url), path = u.pathname.slice('/owner/'.length), post = req.method === 'POST';
  if (!post && req.method !== 'GET') return reply({ error: 'Not allowed' }, 405);
  if (post && req.headers.get('origin') !== u.origin) return reply({ error: 'Not allowed' }, 403);
  if (!env.OWNER_KEY?.trim()) return reply({ error: 'The owner page is not set up yet' }, 503);
  let b = {}; if (post) { const t = await req.text(); try { b = t.length < 3000 ? JSON.parse(t) || {} : {}; } catch {} }
  if (path === 'login' && post) {
    if (!(await env.OWNER_LIMIT.limit({ key: req.headers.get('cf-connecting-ip') || 'none' })).success) return reply({ error: 'Too many tries. Wait a minute' }, 429);
    const good = typeof b.pass === 'string' && await sha(b.pass.trim()) === await sha(env.OWNER_KEY.trim()), token = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join('');
    const r = await ask(env, 'login', { good, hash: await sha(token + ':' + env.OWNER_KEY) });
    return r.ok ? reply({ in: true }, 200, cookie(token, YEAR / 1000)) : reply(await r.json(), r.status);
  }
  const token = (req.headers.get('cookie') || '').match(/(?:^|;\s*)__Secure-owner=([0-9a-f]{64})(?:;|$)/)?.[1], hash = token && await sha(token + ':' + env.OWNER_KEY);
  const who = hash ? await ask(env, 'who', { hash }).then(r => r.json()) : null;
  if (!who?.ok) return reply({ error: 'Sign in first' }, 401);
  if (path === 'logout' && post) { await ask(env, 'logout', { hash }); return reply({ in: false }, 200, cookie('', 0)); }
  if (path === 'messages' && !post) { const r = await env.FEEDBACK.prepare('SELECT id, at, message, read FROM feedback ORDER BY id DESC LIMIT 200').all(), n = await env.FEEDBACK.prepare('SELECT COUNT(*) AS n FROM feedback WHERE read = 0').first(); return reply({ messages: r.results, unread: n.n, phones: who.phones, league: await names(env).catch(() => null), leagues: { boro: await names(env, CLUBS.boro).catch(() => null) }, fixed: await fixed(env).catch(() => ({})) }); }
  if (path === 'sort' && post) { const r = await sortStory(env, b); return r ? reply(r) : reply({ error: 'Not understood' }, 400); }
  if (path === 'name' && post) { // Both clubs number their nicknames from 1, so the club matters. Pages from before there were two do not send one, and mean Leeds.
    const club = b.club === undefined ? LEEDS : typeof b.club === 'string' && Object.hasOwn(CLUBS, b.club) ? CLUBS[b.club] : null; if (!club || !Number.isInteger(b.n)) return reply({ error: 'Not understood' }, 400);
    return b.do === 'remove' ? removeName(env, b.n, club) : b.do === 'code' ? newCodeFor(env, b.n, club) : reply({ error: 'Not understood' }, 400);
  }
  if (path === 'message' && post) {
    const id = Number.isInteger(b.id) ? b.id : 0, q = { read: 'UPDATE feedback SET read = 1 WHERE id = ?', unread: 'UPDATE feedback SET read = 0 WHERE id = ?', delete: 'DELETE FROM feedback WHERE id = ?', all: 'UPDATE feedback SET read = 1 WHERE id <= ?' }[b.do];
    if (!q || id < 1) return reply({ error: 'Not understood' }, 400); await env.FEEDBACK.prepare(q).bind(id).run(); return reply({ done: true });
  }
  if (path === 'alert' && post) {
    if (!pushHost(b.endpoint)) return reply({ error: 'Not understood' }, 400);
    if (b.on) try { if (un64(b.auth).length !== 16) throw 0; await crypto.subtle.importKey('raw', un64(b.p256dh), EC, false, []); } catch { return reply({ error: 'Not understood' }, 400); }
    await ask(env, 'alert', { endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth, on: b.on === true, hash, tag: await tagOf(env) }); return reply({ on: b.on === true });
  }
  return reply({ error: 'Not found' }, 404);
}
