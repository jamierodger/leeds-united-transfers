// Which club this run is for. Each run handles one club: CLUB=leeds node src/collect.mjs. With nothing set, it is Leeds.
// Names, words and addresses come from clubs/<club>.js, so no other file in this folder should mention a club by name.
import { readFileSync } from 'node:fs';
const id = process.env.CLUB || 'leeds'; if (!/^[a-z]+$/.test(id)) throw new Error('CLUB is not a club');
export const club = (await import(`../clubs/${id}.js`)).default;
// One name stays as it is. Several become (?:one|other), so either can be dropped into a longer pattern.
const any = list => list.length > 1 ? `(?:${list.join('|')})` : list[0], bosses = club.manager.split(' ');
export const US = any(club.us), FULL = club.full, NICK = club.nick, NICKWORD = club.nickWord, GROUND = club.ground, GROUNDWORD = club.groundWord, FIRST = bosses[0], BOSS = bosses.slice(1).join(' ');
export const low = s => s.toLowerCase(), whole = list => list.map(w => `\\b${w}\\b`).join('|');
// A pattern with the club's own words in it: rx('i')`\bjoins? ${US}\b` is /\bjoins? Leeds\b/i.
export const rx = (flags = '') => (text, ...words) => new RegExp(String.raw(text, ...words), flags);
const NAME = rx('i')`^${club.name}`, SHORT = rx('i')`^${US}`, LEAGUE = rx('i')`${club.league.name}`;
export const isUs = name => NAME.test(name || ''), looksUs = name => SHORT.test(name || ''), inLeague = comp => LEAGUE.test(comp || '');
// Our own hand-sorted headlines, then another club's with its names changed to ours.
export function lessonsOf() {
  const from = club.lessonsFrom; if (!from) return config('lessons.json').topics;
  const swaps = [[from.name, club.name], [from.ground, club.ground], ...from.us.map(w => [w, club.us[0]]), [from.nickWord, club.nickWord], [from.manager.split(' ')[0], FIRST], [from.manager.split(' ').slice(1).join(' '), BOSS]];
  const own = config('lessons.json').topics;
  return Object.fromEntries(Object.entries(shared('lessons.json').topics).map(([t, a]) => [t, [...(own[t] || []), ...a.map(x => swaps.reduce((s, [p, q]) => s.replace(new RegExp(`\\b${p}\\b`, 'g'), q), x))]]));
}
// Files: a club's own come from its folder. Facts that are the same for everyone, such as window dates, sit at the top of config/.
export const ownFile = (dir, name) => new URL(`../${dir}/${club.folder}${name}`, import.meta.url);
export const config = name => JSON.parse(readFileSync(ownFile('config', name), 'utf8')), shared = name => JSON.parse(readFileSync(new URL('../config/' + name, import.meta.url), 'utf8'));
