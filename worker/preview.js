// The test version of the app, at its own address with its own votes. The live app is worker/index.js and is not touched by this file.
// News comes from the live copy on GitHub, so it is as fresh as the real app. Alerts, feedback and the owner page are switched off.
import { clubFrom } from './clubs.js';
import { vote } from './votes.js';
import { league } from './league.js';
export { Votes } from './votes.js';
export { League } from './league.js';
const RAW = 'https://raw.githubusercontent.com/jamierodger/leeds-united-transfers/', NEWS = { '/data.json': RAW + 'main/public/data.json', '/boro/data.json': RAW + 'main/public/boro/data.json' };
const off = () => Response.json({ error: 'Switched off in the test version' }, { status: 503, headers: { 'cache-control': 'no-store' } });
export function preview(env, get = fetch) {
  const news = async at => {
    const r = await get(NEWS[at], { cf: { cacheTtl: 120, cacheEverything: true } }).catch(() => null);
    // Anything new that the live copy does not have yet comes from this version's own copy.
    const own = r?.ok && await env.ASSETS.fetch('https://assets.local' + at).then(x => x.json()).catch(() => ({}));
    const live = r?.ok ? await r.json() : null;
    if (live && own.videos?.matches?.some(m => m.short.length) && !live.videos?.matches?.some(m => m.short.length)) live.videos = own.videos;
    if (live) for (const p of live.squad || []) p.ig ??= own.squad?.find(o => o.name === p.name)?.ig;
    return live ? new Response(JSON.stringify({ ...own, ...live }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache' } }) : env.ASSETS.fetch('https://assets.local' + at);
  };
  return { VOTES: env.VOTES, LEAGUE: env.LEAGUE, LEAGUE_LIMIT: env.LEAGUE_LIMIT, ASSETS: { fetch: r => { const at = new URL(r.url || r).pathname; return Object.hasOwn(NEWS, at) ? news(at) : env.ASSETS.fetch(r); } } };
}
export default {
  async fetch(req, env) {
    const { club, path, req: q } = clubFrom(req), e = preview(env); let r;
    if (path.startsWith('/votes/')) r = await vote(q, e, Date.now(), club).catch(x => { console.log('Votes: ' + x.message); return Response.json({ error: 'Voting is not working right now' }, { status: 503 }); });
    else if (path.startsWith('/league/')) r = await league(q, e, Date.now(), club).catch(x => { console.log('League: ' + x.message); return Response.json({ error: 'The league is not working right now' }, { status: 503 }); });
    else if (/^\/(ai|alerts|feedback|owner)\//.test(path)) r = off();
    else r = await e.ASSETS.fetch(req);
    r = new Response(r.body, r); r.headers.set('x-robots-tag', 'noindex'); return r;
  }
};
