// Which club a request is for. An address that starts with a club's folder, such as /boro/votes/, is for that club. Any other is for Leeds. Each club has its own data files, and its own boxes of votes, alerts and league players.
import leeds from '../clubs/leeds.js';
import boro from '../clubs/boro.js';
export const LEEDS = leeds, CLUBS = { leeds, boro };
export function clubFrom(req) {
  const u = new URL(req.url); if (!u.pathname.startsWith('/' + boro.folder)) return { club: LEEDS, path: u.pathname, req };
  u.pathname = u.pathname.slice(boro.folder.length); return { club: boro, path: u.pathname, req: new Request(u, req) };
}
// The name of a vote's box. Leeds came first, so its boxes have no club in front.
export const boxName = (club, id) => (club.folder ? club.id + ':' : '') + id;
// A club's file, such as data.json, from the published website.
export const file = (env, name, club = LEEDS) => env.ASSETS.fetch('https://assets.local/' + club.folder + name).then(r => r.json());
