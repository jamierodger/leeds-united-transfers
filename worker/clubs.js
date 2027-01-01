// Which club a request is for. Only Leeds for now. Each club has its own data files, and its own boxes of votes, alerts and league players.
import leeds from '../clubs/leeds.js';
export const LEEDS = leeds;
// A club's file, such as data.json, from the published website.
export const file = (env, name, club = LEEDS) => env.ASSETS.fetch('https://assets.local/' + club.folder + name).then(r => r.json());
