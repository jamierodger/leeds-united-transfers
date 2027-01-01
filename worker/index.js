// Serves the website, fan votes (votes.js), the prediction league (league.js), phone alerts (alerts.js), plus one private route that lets this repository's own GitHub workflow use Cloudflare's AI,
// and a timer that starts that workflow. The timer needs a secret called GITHUB_KEY, set in Cloudflare, never here.
import { vote } from './votes.js';
import { league } from './league.js';
import { owner, lessons } from './owner.js';
import { feedback } from './feedback.js';
import { alerts, check } from './alerts.js';
import { leaving, farewell } from './moved.js';
import { clubFrom, file } from './clubs.js';
export { Votes } from './votes.js';
export { League } from './league.js';
export { Alerts } from './alerts.js';
const ISS = 'https://token.actions.githubusercontent.com', REPO = 'jamierodger/leeds-united-transfers';
const MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/zai-org/glm-4.7-flash'];
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), json = s => JSON.parse(new TextDecoder().decode(bytes(s)));
export async function allowed(jwt, get = fetch, now = Date.now()) {
  try {
    const [h, p, s] = jwt.split('.'), head = json(h), c = json(p);
    if (head.alg !== 'RS256' || c.iss !== ISS || c.aud !== 'leeds-tracker' || c.repository !== REPO || c.ref !== 'refs/heads/main' || !(c.exp * 1000 > now) || c.nbf * 1000 > now + 60000) return false;
    const key = (await (await get(ISS + '/.well-known/jwks', { cf: { cacheTtl: 3600 } })).json()).keys.find(k => k.kid === head.kid); if (!key) return false;
    const k = await crypto.subtle.importKey('jwk', { kty: key.kty, n: key.n, e: key.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, bytes(s), new TextEncoder().encode(h + '.' + p));
  } catch { return false; }
}
// Around a match the app looks more often: from 75 minutes before kick-off until the teams are in, and after the whistle until it knows who came on.
export function matchTime(d, now) {
  return [d?.matchday?.next, d?.matchday?.last].some(m => { if (!m || m.tbc) return false; const ago = (now - Date.parse(m.date)) / 60000; return (ago > -74 && ago < 0 && !m.sheet) || (ago > 100 && ago < 240 && !m.sheet?.final); });
}
// Starts the news update on GitHub, unless one ran in the last 45 minutes (14 around a match).
export async function tick(env, get = fetch, now = Date.now(), usual = true) {
  if (!env.GITHUB_KEY) return 'No GITHUB_KEY secret yet, so nothing was started';
  const d = await file(env, 'data.json').catch(() => null), last = Date.parse(d?.updated) || 0, match = matchTime(d, now);
  if (!usual && !match) return null;
  if (now - last < (match ? 14 : 45) * 60000) return 'Checked recently, so nothing was started';
  const r = await get(`https://api.github.com/repos/${REPO}/actions/workflows/update.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main' }), headers: { authorization: 'Bearer ' + env.GITHUB_KEY.trim(), accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'leeds-tracker-timer' } });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}${r.status === 401 ? ': the key is wrong or has expired' : r.status === 403 || r.status === 404 ? ': the key cannot run actions on this repository' : ''}`);
  return 'Update started';
}
export default {
  // Every 5 minutes: look for new alerts. At 10 and 40 past, and every 15 minutes or so around a match: start the news update too. One failing does not stop the other.
  async scheduled(event, env) {
    const jobs = [check(env).then(r => r.json()).then(r => r.alerts && console.log(`Alerts: ${r.alerts} new, ${r.queued} to send`))];
    jobs.push(tick(env, fetch, Date.now(), new Date(event.scheduledTime).getUTCMinutes() % 30 === 10).then(t => t && console.log(t)));
    const bad = (await Promise.allSettled(jobs)).filter(j => j.status === 'rejected'); if (bad.length) throw new Error(bad.map(b => b.reason?.message).join('. '));
  },
  async fetch(req, env) {
    if (leaving(req)) return farewell();
    const path = new URL(req.url).pathname;
    const at = clubFrom(req);
    if (at.path.startsWith('/votes/')) return vote(at.req, env, Date.now(), at.club).catch(e => { console.log('Votes: ' + e.message); return Response.json({ error: 'Voting is not working right now' }, { status: 503 }); });
    if (at.path.startsWith('/league/')) return league(at.req, env, Date.now(), at.club).catch(e => { console.log('League: ' + e.message); return Response.json({ error: 'The league is not working right now' }, { status: 503 }); });
    if (at.path.startsWith('/alerts/')) return alerts(at.req, env, at.club).catch(e => { console.log('Alerts: ' + e.message); return Response.json({ error: 'Alerts are not working right now' }, { status: 503 }); });
    if (path.startsWith('/feedback/')) return feedback(req, env).catch(e => { console.log('Feedback: ' + e.message); return Response.json({ error: 'Feedback is not working right now' }, { status: 503 }); });
    if (path.startsWith('/owner/')) return owner(req, env).catch(e => { console.log('Owner: ' + e.message); return Response.json({ error: 'The owner page is not working right now' }, { status: 503 }); });
    if (path === '/ai/lessons' && req.method === 'GET') return lessons(env).then(l => Response.json(l, { headers: { 'cache-control': 'public, max-age=60' } })).catch(e => { console.log('Lessons: ' + e.message); return Response.json({ error: 'Not available' }, { status: 503 }); });
    if (path !== '/ai/brief') return env.ASSETS.fetch(req);
    if (req.method !== 'POST') return new Response('Not found', { status: 404 });
    if (!await allowed((req.headers.get('authorization') || '').replace(/^Bearer /, ''))) return new Response('Not allowed', { status: 403 });
    const body = await req.text(); if (body.length > 40000) return new Response('Too long', { status: 413 });
    const { messages, backup } = JSON.parse(body);
    try {
      const r = await env.AI.run(MODELS[backup ? 1 : 0], { messages, max_tokens: 3000, temperature: 0.2, chat_template_kwargs: { enable_thinking: false } });
      return Response.json({ text: r.choices?.[0]?.message?.content ?? r.response ?? '' });
    } catch (e) { return new Response(String(e?.message || e).slice(0, 200), { status: 502 }); }
  }
};
