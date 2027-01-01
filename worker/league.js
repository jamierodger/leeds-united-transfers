// The prediction league. A nickname belongs to a random device number, with no email or password.
// One code brings the nickname, votes and settings to any other device, and keeps them all in step. It also works without a nickname.
// 3 points for the exact score, 1 for the right result. Every prediction is copied here from votes.js, and only people with a nickname are listed.
import { checkName } from './names.js';
import { LEEDS, file as asset } from './clubs.js';
const reply = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O or U, so a code is easy to copy out
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => ABC[b & 31]).join('').replace(/(.{4})(?=.)/g, '$1-');
export const tidyCode = s => String(s ?? '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
export const points = (pick, us, them) => { const [a, b] = pick.split('-').map(Number); return a === us && b === them ? 3 : Math.sign(a - b) === Math.sign(us - them) ? 1 : 0; };
const box = (env, club = LEEDS) => env.LEAGUE.get(env.LEAGUE.idFromName(club.store)), call = (env, path, body, club) => box(env, club).fetch('https://league.local/' + path, { method: 'POST', body: JSON.stringify(body) });
// The season runs from 1 July. Results come from the app's own data.
const season = (team, data) => { const from = team.season.slice(0, 4) + '-07-01'; return { season: team.season, from, results: (data.league?.results || []).filter(r => r.us != null && r.them != null).map(r => [ukDay(r.date), r.us, r.them]) }; };
const ukDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
// Settings that follow someone between devices. Only these are kept, and only in these shapes, so nothing personal can be saved here.
const LIST = v => Array.isArray(v) && v.length <= 60 && v.every(x => typeof x === 'string' && x.length <= 60), ONE = re => v => typeof v === 'string' && re.test(v), YN = v => typeof v === 'boolean';
const KEEP = { size: ONE(/^(small|standard|large|xl)$/), theme: ONE(/^(auto|light|dark|retro)$/), cards: ONE(/^(detailed|compact)$/), tab: ONE(/^[a-z]{2,12}$/), min: v => [0, 25, 45, 65].includes(v), mute: LIST, skip: LIST, rivals: LIST, spoil: YN, insta: YN, video: YN };
export const tidySettings = o => o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(KEEP).filter(([k, ok]) => ok(o[k])).map(([k]) => [k, o[k]])) : null;
// Copies a vote that votes.js has already checked. Voting still works if this fails.
export async function keepPick(env, match, { kind, value, voter }, now = Date.now(), club = LEEDS) {
  if (!env.LEAGUE) return; for (let go = 0; go < 2; go++) try { if ((await call(env, 'pick', { id: voter, kind, match, value, at: now }, club)).ok) return; } catch (e) { console.log('League: ' + e.message); }
}
export async function league(req, env, now = Date.now(), club = LEEDS) {
  const u = new URL(req.url), path = u.pathname.slice('/league/'.length), post = req.method === 'POST'; if (!post && req.method !== 'GET') return reply({ error: 'Not allowed' }, 405);
  if (!post && path === 'table') { const [t, d] = await Promise.all([asset(env, 'team.json', club), asset(env, 'data.json', club)]); return reply({ ...await call(env, 'table', season(t, d), club).then(r => r.json()), season: t.season, practice: !!t.leaguePractice }); }
  if (!post && path.startsWith('picks/')) {
    const id = path.slice(6), md = (await asset(env, 'data.json', club)).matchday; if (!/^(?:\d{4}-\d\d-\d\d|finish)-[a-z0-9-]{2,40}$/.test(id)) return reply({ error: 'No such match' }, 404);
    // Scores stay hidden until kick-off, so nobody can copy.
    const early = [md?.next, md?.last].some(m => m?.id === id && now < Date.parse(m.date)) || (!id.startsWith('finish-') && ![md?.next?.id, md?.last?.id].includes(id) && id.slice(0, 10) >= ukDay(now));
    return call(env, 'picks', { match: id, early }, club);
  }
  if (!post) return reply({ error: 'Not found' }, 404);
  if (req.headers.get('origin') !== u.origin) return reply({ error: 'Not allowed' }, 403);
  const text = await req.text(); let b; try { b = text.length < (path === 'sync' ? 6000 : 600) ? JSON.parse(text) : null; } catch { b = null; } if (!b || typeof b !== 'object') return reply({ error: 'Not understood' }, 400);
  if (path !== 'restore' && !ID.test(b.voter)) return reply({ error: 'Not understood' }, 400);
  if (path === 'me') { const [t, d] = await Promise.all([asset(env, 'team.json', club), asset(env, 'data.json', club)]); return call(env, 'me', { id: b.voter, ...season(t, d) }, club); }
  if (path === 'sync') return call(env, 'sync', { id: b.voter, rev: Number.isSafeInteger(b.rev) ? b.rev : 0, data: tidySettings(b.settings), at: now }, club);
  if (!['name', 'code', 'forget', 'restore', 'unsync'].includes(path)) return reply({ error: 'Not found' }, 404);
  const ip = req.headers.get('cf-connecting-ip') || 'none'; if (env.LEAGUE_LIMIT && !(await env.LEAGUE_LIMIT.limit({ key: ip })).success) return reply({ error: 'Too many tries. Wait a minute' }, 429);
  if (path === 'unsync') return call(env, 'unsync', { id: b.voter }, club);
  if (path === 'forget') return call(env, 'forget', { id: b.voter }, club);
  if (path === 'restore') { const c = tidyCode(b.code); return c.length === 12 ? call(env, 'restore', { code: await sha(c) }, club) : reply({ error: 'A code has 12 letters and numbers' }, 400); }
  const code = newCode(), hash = await sha(tidyCode(code));
  if (path === 'code') { const r = await call(env, 'code', { id: b.voter, code: hash, ip, at: now }, club); return r.ok ? reply({ code }) : r; }
  const d = await asset(env, 'data.json', club).catch(() => ({})), t = await asset(env, 'team.json', club), n = checkName(b.name, (d.squad || []).map(p => p.name), club); if (n.error) return reply(n, 400);
  const r = await call(env, 'name', { id: b.voter, ...n, code: hash, ip, at: now, ...season(t, d) }, club), j = await r.json(); return r.ok ? reply({ name: j.name, ...(j.made && { code }) }) : reply(j, r.status);
}
export class League {
  constructor(ctx) {
    this.sql = ctx.storage.sql; this.seen = new Map(); // addresses are only held in memory, to stop one connection making lots of names
    for (const q of ['CREATE TABLE IF NOT EXISTS players (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE, name TEXT, key TEXT UNIQUE, code TEXT UNIQUE, at INTEGER, p INTEGER DEFAULT 0, x INTEGER DEFAULT 0, o INTEGER DEFAULT 0, g INTEGER DEFAULT 0)',
      'CREATE INDEX IF NOT EXISTS best ON players (p DESC, x DESC, name)', 'CREATE TABLE IF NOT EXISTS picks (id TEXT, kind TEXT, match TEXT, value TEXT, at INTEGER, PRIMARY KEY (match, kind, id)) WITHOUT ROWID',
      'CREATE INDEX IF NOT EXISTS mine ON picks (id)', 'CREATE TABLE IF NOT EXISTS gone (id TEXT PRIMARY KEY, times INTEGER) WITHOUT ROWID', 'CREATE TABLE IF NOT EXISTS banned (key TEXT PRIMARY KEY) WITHOUT ROWID', 'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID',
      'CREATE TABLE IF NOT EXISTS sync (id TEXT PRIMARY KEY, code TEXT UNIQUE, data TEXT, rev INTEGER DEFAULT 0, at INTEGER) WITHOUT ROWID']) this.sql.exec(q);
  }
  all(q, ...a) { return [...this.sql.exec(q, ...a)]; }
  // Works out one person's points for the season.
  score(id, { from, results }) {
    const at = new Map(results.map(r => [r[0], r])); let p = 0, x = 0, o = 0, g = 0;
    for (const k of this.all("SELECT match, value FROM picks WHERE id = ? AND kind = 'score' AND match >= ?", id, from)) { const r = at.get(k.match.slice(0, 10)); if (!r) continue; const s = points(k.value, r[1], r[2]); g++; p += s; if (s === 3) x++; if (s) o++; }
    this.sql.exec('UPDATE players SET p = ?, x = ?, o = ?, g = ? WHERE id = ?', p, x, o, g, id);
  }
  // Only when a result is new or has been corrected. Predictions from past seasons are cleared at the same time.
  settle(s) {
    const v = JSON.stringify([s.from, s.results]); if (this.all("SELECT v FROM meta WHERE k = 'done'")[0]?.v === v) return;
    this.sql.exec("DELETE FROM picks WHERE kind != 'finish' AND match < ?", s.from); for (const { id } of this.all('SELECT id FROM players')) this.score(id, s);
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('done', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", v);
  }
  picks(id) { const o = { score: {}, motm: {}, finish: {} }; for (const k of this.all('SELECT kind, match, value FROM picks WHERE id = ?', id)) o[k.kind][k.kind === 'finish' ? k.match.slice(7) : k.match] = k.value; return o; }
  // Stops one connection making lots of new entries in a day.
  many(key, at) { const day = (this.seen.get(key) || []).filter(t => at - t < 864e5); if (day.length >= 20) return true; this.seen.set(key, [...day, at]); return false; }
  place(m) { return 1 + this.all('SELECT COUNT(*) AS n FROM players WHERE p > ? OR (p = ? AND x > ?)', m.p, m.p, m.x)[0].n; }
  async fetch(req) {
    const b = await req.json(), path = new URL(req.url).pathname.slice(1), who = b.id && this.all('SELECT * FROM players WHERE id = ?', b.id)[0];
    if (path === 'pick') { this.sql.exec('INSERT INTO picks (id, kind, match, value, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (match, kind, id) DO UPDATE SET value = excluded.value, at = excluded.at', b.id, b.kind, b.match, b.value, b.at); return reply({ done: true }); }
    if (path === 'table') {
      this.settle(b); let r = 0, last = ''; const rows = this.all('SELECT name, p, x, o, g FROM players ORDER BY p DESC, x DESC, name LIMIT 50').map((m, i) => { const k = m.p + '.' + m.x; if (k !== last) { r = i + 1; last = k; } return { r, ...m }; });
      return reply({ players: this.all('SELECT COUNT(*) AS n FROM players')[0].n, rows });
    }
    if (path === 'me') {
      this.settle(b); if (!who) return reply({ name: null, removed: !!this.all('SELECT times FROM gone WHERE id = ?', b.id)[0] });
      return reply({ name: who.name, r: this.place(who), p: who.p, x: who.x, o: who.o, g: who.g, picks: this.picks(b.id) });
    }
    // Keeps one person's devices in step. The last change wins. Only for people who have a code.
    if (path === 'sync') {
      let m = this.all('SELECT * FROM sync WHERE id = ?', b.id)[0]; if (!m && !who) return reply({ off: true });
      if (!m) { this.sql.exec('INSERT INTO sync (id, code, data, rev, at) VALUES (?, ?, NULL, 0, ?)', b.id, who.code, b.at); m = { rev: 0, data: null }; }
      if (b.data) { m = { rev: m.rev + 1, data: null }; this.sql.exec('UPDATE sync SET data = ?, rev = ?, at = ? WHERE id = ?', JSON.stringify(b.data), m.rev, b.at, b.id); }
      else if (!(m.at > b.at - 30 * 864e5)) this.sql.exec('UPDATE sync SET at = ? WHERE id = ?', b.at, b.id);
      return reply({ rev: m.rev, settings: m.data && m.rev !== b.rev ? JSON.parse(m.data) : null, name: who?.name ?? null, picks: this.picks(b.id) });
    }
    if (path === 'picks') {
      const list = kind => this.all('SELECT players.name AS n, picks.value AS v FROM picks JOIN players ON players.id = picks.id WHERE picks.match = ? AND picks.kind = ? ORDER BY picks.at DESC LIMIT 100', b.match, kind).map(k => [k.n, k.v]);
      return reply(b.match.startsWith('finish-') ? { finish: list('finish') } : { motm: list('motm'), ...(b.early ? { early: true } : { score: list('score') }) });
    }
    if (path === 'name') {
      if ((this.all('SELECT times FROM gone WHERE id = ?', b.id)[0]?.times || 0) >= 3) return reply({ error: 'You cannot set a nickname any more' }, 403);
      if (this.all('SELECT key FROM banned WHERE key = ?', b.key)[0]) return reply({ error: 'That nickname is not allowed. Try another' }, 400);
      if (this.all('SELECT id FROM players WHERE key = ? AND id != ?', b.key, b.id)[0]) return reply({ error: 'Someone already has that nickname. Try another' }, 409);
      if (who) { this.sql.exec('UPDATE players SET name = ?, key = ? WHERE id = ?', b.name, b.key, b.id); return reply({ name: b.name }); }
      if (b.ip !== 'none' && this.many(b.ip, b.at)) return reply({ error: 'Too many new nicknames from this connection. Try tomorrow' }, 429);
      const old = this.all('SELECT code FROM sync WHERE id = ?', b.id)[0]; // someone who already has a code keeps it
      this.sql.exec('INSERT INTO players (id, name, key, code, at) VALUES (?, ?, ?, ?, ?)', b.id, b.name, b.key, old?.code || b.code, b.at); this.score(b.id, b);
      if (!old) this.sql.exec('INSERT INTO sync (id, code, data, rev, at) VALUES (?, ?, NULL, 0, ?)', b.id, b.code, b.at); return reply({ name: b.name, made: !old });
    }
    if (path === 'code') {
      const m = this.all('SELECT id FROM sync WHERE id = ?', b.id)[0]; if (!m && !who && b.ip !== 'none' && this.many('code ' + b.ip, b.at)) return reply({ error: 'Too many new codes from this connection. Try tomorrow' }, 429);
      this.sql.exec('DELETE FROM sync WHERE at < ?', b.at - 550 * 864e5); // not opened for a year and a half
      if (m) this.sql.exec('UPDATE sync SET code = ?, at = ? WHERE id = ?', b.code, b.at, b.id); else this.sql.exec('INSERT INTO sync (id, code, data, rev, at) VALUES (?, ?, NULL, 0, ?)', b.id, b.code, b.at);
      if (who) this.sql.exec('UPDATE players SET code = ? WHERE id = ?', b.code, b.id); return reply({ done: true });
    }
    if (path === 'unsync') { this.sql.exec('DELETE FROM sync WHERE id = ?', b.id); return reply({ done: true }); }
    if (path === 'forget') { this.sql.exec('DELETE FROM players WHERE id = ?', b.id); this.sql.exec('DELETE FROM picks WHERE id = ?', b.id); return reply({ done: true }); }
    if (path === 'restore') { const m = this.all('SELECT id FROM sync WHERE code = ?', b.code)[0] || this.all('SELECT id FROM players WHERE code = ?', b.code)[0]; return m ? reply({ voter: m.id, name: this.all('SELECT name FROM players WHERE id = ?', m.id)[0]?.name ?? null }) : reply({ error: 'That code was not found. Check it and try again' }, 404); }
    // For the owner's page. Device numbers never leave here.
    if (path === 'names') return reply({ total: this.all('SELECT COUNT(*) AS n FROM players')[0].n, names: this.all('SELECT n, name, at, p FROM players ORDER BY n DESC LIMIT 100') });
    // For someone who has lost their code. The old one stops working. Their nickname, points and predictions stay as they are.
    if (path === 'recode') {
      const m = this.all('SELECT id, name FROM players WHERE n = ?', b.n)[0]; if (!m) return reply({ error: 'That nickname has gone' }, 404);
      this.sql.exec('UPDATE players SET code = ? WHERE id = ?', b.code, m.id); this.sql.exec('INSERT INTO sync (id, code, data, rev, at) VALUES (?, ?, NULL, 0, ?) ON CONFLICT (id) DO UPDATE SET code = excluded.code, at = excluded.at', m.id, b.code, b.at); return reply({ name: m.name });
    }
    if (path === 'remove') {
      const m = this.all('SELECT id, key FROM players WHERE n = ?', b.n)[0]; if (!m) return reply({ error: 'That nickname has already gone' }, 404);
      this.sql.exec('DELETE FROM players WHERE n = ?', b.n); this.sql.exec('INSERT OR IGNORE INTO banned (key) VALUES (?)', m.key); this.sql.exec('INSERT INTO gone (id, times) VALUES (?, 1) ON CONFLICT (id) DO UPDATE SET times = times + 1', m.id); return reply({ done: true });
    }
    return reply({ error: 'Not found' }, 404);
  }
}
export const names = async (env, club) => (await call(env, 'names', {}, club)).json(), removeName = (env, n, club) => call(env, 'remove', { n }, club);
export async function newCodeFor(env, n, club) { const code = newCode(), r = await call(env, 'recode', { n, code: await sha(tidyCode(code)), at: Date.now() }, club); return r.ok ? reply({ ...await r.json(), code }) : r; }
