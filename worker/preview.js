// The test version of the app, at its own address with its own votes. The live app is worker/index.js and is not touched by this file.
// News comes from the live copy on GitHub, so it is as fresh as the real app. Alerts, feedback and the owner page are switched off.
import { vote } from './votes.js';
import { league } from './league.js';
export { Votes } from './votes.js';
export { League } from './league.js';
const NEWS = 'https://raw.githubusercontent.com/jamierodger/leeds-united-transfers/main/public/data.json';
const off = () => Response.json({ error: 'Switched off in the test version' }, { status: 503, headers: { 'cache-control': 'no-store' } });
export function preview(env, get = fetch) {
  const news = async () => {
    const r = await get(NEWS, { cf: { cacheTtl: 120, cacheEverything: true } }).catch(() => null);
    // Anything new that the live copy does not have yet comes from this version's own copy.
    const own = r?.ok && await env.ASSETS.fetch('https://assets.local/data.json').then(x => x.json()).catch(() => ({}));
    return r?.ok ? new Response(JSON.stringify({ ...own, ...await r.json(), ...(own?.videos && { videos: own.videos }) }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache' } }) : env.ASSETS.fetch('https://assets.local/data.json');
  };
  return { VOTES: env.VOTES, LEAGUE: env.LEAGUE, LEAGUE_LIMIT: env.LEAGUE_LIMIT, ASSETS: { fetch: r => new URL(r.url || r).pathname === '/data.json' ? news() : env.ASSETS.fetch(r) } };
}
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname, e = preview(env); let r;
    if (path.startsWith('/votes/')) r = await vote(req, e).catch(x => { console.log('Votes: ' + x.message); return Response.json({ error: 'Voting is not working right now' }, { status: 503 }); });
    else if (path.startsWith('/league/')) r = await league(req, e).catch(x => { console.log('League: ' + x.message); return Response.json({ error: 'The league is not working right now' }, { status: 503 }); });
    else if (/^\/(ai|alerts|feedback|owner)\//.test(path)) r = off();
    else r = await e.ASSETS.fetch(req);
    r = new Response(r.body, r); r.headers.set('x-robots-tag', 'noindex'); return r;
  }
};
