// Fan votes: one small counter per match, and one per season for the final position. It keeps a random device number and the vote, and no names or addresses.
import { keepPick } from './league.js';
import { LEEDS, boxName, file } from './clubs.js';
const HOUR = 36e5, DAY = 24 * HOUR;
export const OPENS = 105 * 60000, FOR = 5 * DAY; // man of the match opens 1h45 after kick-off and runs until the next kick-off, for at most five days
const reply = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
const flat = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Man of the match is for players who played. Until the full team sheet is in, anyone in the squad can be picked.
export function voteFor(data, m) {
  const s = m.sheet, played = s ? [...s.started, ...s.on].map(p => p.name) : []; return s?.final ? played : [...new Set([...played, ...(data.squad || []).filter(p => !p.out).map(p => p.name)])];
}
// What may be voted on right now, taken from the app's own data.
export function openFor(data, id, now) {
  const md = data?.matchday, m = [md?.last, md?.next].find(x => x?.id === id); if (!m) return null;
  const ko = +new Date(m.date), after = md.next && md.next.id !== id ? +new Date(md.next.date) : Infinity;
  return { score: now < ko && !m.tbc, motm: now >= ko + OPENS && now < Math.min(after, ko + FOR), players: voteFor(data, m) };
}
// Where will the club finish? One prediction each season, open until the date in public/team.json.
async function finish(req, env, id, now, club) {
  if (req.method !== 'GET' && req.method !== 'POST') return reply({ error: 'Not allowed' }, 405);
  const team = await file(env, 'team.json', club).catch(() => null); if (!team || id !== 'finish-' + team.season) return reply({ error: 'No such vote' }, 404);
  const box = env.VOTES.get(env.VOTES.idFromName(boxName(club, id))); if (req.method === 'GET') return box.fetch('https://votes.local/');
  const b = await ballot(req); if (b instanceof Response) return b;
  if (b.kind !== 'finish' || !/^[1-9]\d?$/.test(b.value) || +b.value > team.teams) return reply({ error: 'Vote not understood' }, 400);
  if (now > Date.parse(team.finishCloses)) return reply({ error: 'Predictions have closed' }, 409);
  return cast(env, id, box, req, b, now, club);
}
// Reads a vote, and turns away anything from another website or without a proper device number.
async function ballot(req) {
  const from = req.headers.get('origin'); if (from && new URL(from).host !== new URL(req.url).host) return reply({ error: 'Not allowed' }, 403);
  const text = await req.text(); let b; try { b = text.length < 400 ? JSON.parse(text) : null; } catch { b = null; }
  return b && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(b.voter) ? b : reply({ error: 'Vote not understood' }, 400);
}
const cast = async (env, id, box, req, b, now, club) => { const r = await box.fetch('https://votes.local/', { method: 'POST', body: JSON.stringify({ kind: b.kind, value: b.value, voter: b.voter, ip: req.headers.get('cf-connecting-ip') || '' }) }); if (r.ok) await keepPick(env, id, b, now, club); return r; };
export async function vote(req, env, now = Date.now(), club = LEEDS) {
  const id = new URL(req.url).pathname.slice('/votes/'.length); if (id.startsWith('finish-')) return finish(req, env, id, now, club);
  if (!/^\d{4}-\d\d-\d\d-[a-z0-9-]{2,40}$/.test(id)) return reply({ error: 'No such match' }, 404);
  if (req.method !== 'GET' && req.method !== 'POST') return reply({ error: 'Not allowed' }, 405);
  const data = await file(env, 'data.json', club).catch(() => null), open = openFor(data, id, now); if (!open) return reply({ error: 'No such match' }, 404);
  const box = env.VOTES.get(env.VOTES.idFromName(boxName(club, id))); if (req.method === 'GET') return box.fetch('https://votes.local/');
  const b = await ballot(req); if (b instanceof Response) return b;
  if (b.kind === 'score' ? !/^(?:\d|1\d)-(?:\d|1\d)$/.test(b.value) : b.kind !== 'motm' || !open.players.some(p => flat(p) === flat(b.value))) return reply({ error: 'Vote not understood' }, 400);
  if (!open[b.kind]) return reply({ error: b.kind === 'score' ? 'Predictions closed at kick-off' : 'Voting is closed' }, 409);
  return cast(env, id, box, req, b, now, club);
}
export class Votes {
  constructor(ctx) {
    this.sql = ctx.storage.sql; this.seen = new Map(); // addresses are only held in memory, to stop one connection flooding a vote
    this.sql.exec('CREATE TABLE IF NOT EXISTS votes (voter TEXT, kind TEXT, value TEXT, PRIMARY KEY (voter, kind)) WITHOUT ROWID');
    this.count = { score: {}, motm: {} }; for (const r of this.sql.exec('SELECT kind, value, COUNT(*) AS n FROM votes GROUP BY kind, value')) (this.count[r.kind] ??= {})[r.value] = r.n;
  }
  async fetch(req) {
    if (req.method === 'POST') {
      const { kind, value, voter, ip } = await req.json(), old = [...this.sql.exec('SELECT value FROM votes WHERE voter = ? AND kind = ?', voter, kind)][0]?.value, c = this.count[kind] ??= {};
      if (old === undefined && ip) { const s = this.seen.get(ip) || new Set(); s.add(voter + kind); this.seen.set(ip, s); if (s.size > 40) return reply({ error: 'Too many votes from this connection' }, 429); }
      if (old !== value) { this.sql.exec('INSERT INTO votes (voter, kind, value) VALUES (?, ?, ?) ON CONFLICT (voter, kind) DO UPDATE SET value = excluded.value', voter, kind, value); if (old !== undefined && !--c[old]) delete c[old]; c[value] = (c[value] || 0) + 1; }
    }
    return reply(this.count);
  }
}
