// Phone alerts (web push). Off unless someone turns them on. One Durable Object keeps each device's push address and the alert types it
// chose, and works out what is new each time the app's data changes. No names, accounts or IP addresses are stored.
// A browser has one push address for the whole app, so every club shares this object and its key. Leeds' phones are in devices. Any other club's are in fans.
import { LEEDS, CLUBS, file } from './clubs.js';
const MIN = 60000, DAY = 864e5, BATCH = 40, MAX = 5000, SITE = 'https://ourend.violetbirch.co.uk';
export const TYPES = ['deals', 'links', 'match', 'team'], STRONG = 65; // 65 is where the app's "Strong" label starts
const reply = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
const enc = s => new TextEncoder().encode(s), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
export const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), join = (...a) => new Uint8Array(a.flatMap(x => [...new Uint8Array(x)]));
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const slug = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const EC = { name: 'ECDH', namedCurve: 'P-256' };

// Only the real push services, so this can never be used to call other addresses.
export const pushHost = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && !x.username && /^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.(?:apple|services\.mozilla)\.com|(?:[a-z0-9-]+\.)+notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };

// Encrypts one message for one device (RFC 8291), so the push services cannot read it.
export async function seal(text, p256dh, auth) {
  const ua = un64(p256dh), me = await crypto.subtle.generateKey(EC, true, ['deriveBits']), pub = await crypto.subtle.exportKey('raw', me.publicKey), salt = crypto.getRandomValues(new Uint8Array(16));
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, EC, false, []) }, me.privateKey, 256);
  const hkdf = async (key, salt, info, n) => crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', key, 'HKDF', false, ['deriveBits']), n * 8);
  const ikm = await hkdf(shared, un64(auth), join(enc('WebPush: info\0'), ua, pub), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(ikm, salt, enc('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(ikm, salt, enc('Content-Encoding: nonce\0'), 12);
  return join(salt, [0, 0, 16, 0, 65], pub, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc(text), [2])));
}
// Proves to the push service that the message is from this app (VAPID).
export async function pass(endpoint, keys, now) {
  const body = b64(enc('{"typ":"JWT","alg":"ES256"}')) + '.' + b64(enc(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: SITE })));
  const k = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${body}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc(body)))}, k=${keys.pub}`;
}

// Everything in the app's data worth an alert. Each has a key, so it is only ever sent once. None of them gives a score away.
export function events(d, now, club = LEEDS) {
  const us = club.short;
  const out = [], next = d.matchday?.next, clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
  const T = { in: [`has signed for ${us}`, 'From '], 'loan-in': [`has joined ${us} on loan`, 'From '], out: [`has left ${us}`, 'To '], 'loan-out': [`has left ${us} on loan`, 'To '] };
  for (const x of d.season?.deals || []) { const age = now - new Date(x.date); if (T[x.type] && age < 7 * DAY && age > -DAY) out.push({ key: `deal-${x.type}-${slug(x.name)}`, type: 'deals', name: x.name, title: `${x.name} ${T[x.type][0]}`, body: x.club ? T[x.type][1] + x.club : 'Tap for the details', url: '#deals' }); }
  for (const p of d.players || []) if (!p.done && p.cred.score >= STRONG && p.stage !== 'Contract talks' && !p.cred.why.some(w => /denied/.test(w)))
    out.push({ key: `link-${p.dir}-${p.id}`, type: 'links', name: p.name, title: p.dir === 'stay' ? `${p.name}: permanent move reported` : `${p.name}: strong link ${p.dir === 'in' ? 'to ' + us : 'away'}`, body: `${p.clubs.length ? (p.dir === 'stay' ? 'On loan from ' : p.dir === 'in' ? 'From ' : 'To ') + p.clubs.join(' or ') + '. ' : ''}Credibility ${p.cred.score} out of 100`, url: '#player-' + p.id });
  const left = next && !next.tbc ? new Date(next.date) - now : -1;
  if (left > 0 && left <= 65 * MIN) out.push({ key: 'match-' + next.id, type: 'match', name: next.opponent, title: next.home ? `${us} v ${next.opponent}` : `${next.opponent} v ${us}`, body: `Kick-off at ${clock(next.date)}${next.tv?.length ? ` on ${next.tv.filter(c => !/Ultimate|Ultra HDR/.test(c)).join(', ') || next.tv[0]}` : ''}`, url: '#match' });
  const S = { suspended: 'suspended', out: 'out', doubt: 'doubtful', back: 'could return' };
  if (left > 0) for (const p of d.matchday[club.id]?.players || []) if (S[p.status] && !(p.status === 'back' && p.why === 'suspension')) out.push({ key: `team-${next.id}-${slug(p.name)}-${p.status}`, type: 'team', name: `${p.name} ${S[p.status]}`, title: `Team news for ${next.opponent}`, body: `${p.name}: ${S[p.status]}`, url: '#match' });
  return out;
}
// Several of the same kind at once become one alert.
export function bundle(list) {
  return TYPES.flatMap(type => {
    const a = list.filter(e => e.type === type); if (a.length < 2) return a;
    const names = a.slice(0, 4).map(e => e.name).join(', ') + (a.length > 4 ? ` and ${a.length - 4} more` : '');
    return [{ type, title: type === 'deals' ? `${a.length} confirmed deals` : type === 'links' ? `${a.length} strong transfer links` : a[0].title, body: names, url: type === 'links' ? '#in' : a[0].url }];
  });
}
export const quiet = now => { const h = +new Date(now).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/London' }); return h >= 22 || h < 8; };

const box = env => env.ALERTS.get(env.ALERTS.idFromName(LEEDS.store));
// Every phone that gets alerts, whichever club it follows.
const PHONES = 'SELECT endpoint FROM devices UNION SELECT endpoint FROM fans';
export const newFeedback = async (env, message) => box(env).fetch('https://alerts.local/feedback', { method: 'POST', body: JSON.stringify({ message }) });
export const check = env => box(env).fetch('https://alerts.local/check', { method: 'POST' });
export async function alerts(req, env, club = LEEDS) {
  const u = new URL(req.url);
  if (u.pathname === '/alerts/key' && req.method === 'GET') return box(env).fetch('https://alerts.local/key');
  if (u.pathname !== '/alerts/device' || req.method !== 'POST') return reply({ error: 'Not found' }, 404);
  const from = req.headers.get('origin'); if (from && from !== u.origin) return reply({ error: 'Not allowed' }, 403);
  const text = await req.text(); let b; try { b = text.length < 3000 ? JSON.parse(text) : null; } catch { b = null; }
  if (!b || !pushHost(b.endpoint) || !Array.isArray(b.types) || b.types.some(t => !TYPES.includes(t))) return reply({ error: 'Not understood' }, 400);
  if (b.types.length) try {
    if (un64(b.auth).length !== 16) throw 0; await crypto.subtle.importKey('raw', un64(b.p256dh), EC, false, []);
  } catch { return reply({ error: 'Not understood' }, 400); }
  return box(env).fetch('https://alerts.local/device', { method: 'POST', body: JSON.stringify({ endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth, types: [...new Set(b.types)], club: club.id, ip: req.headers.get('cf-connecting-ip') || '' }) });
}

export class Alerts {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.sql = ctx.storage.sql; this.fresh = new Map(); // addresses are only held in memory, to stop one connection flooding it
    for (const q of ['meta (k TEXT PRIMARY KEY, v TEXT)', 'devices (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, types TEXT)', 'fans (club TEXT, endpoint TEXT, p256dh TEXT, auth TEXT, types TEXT, PRIMARY KEY (club, endpoint))', 'seen (key TEXT PRIMARY KEY, at INTEGER)', 'queue (id INTEGER PRIMARY KEY AUTOINCREMENT, endpoint TEXT, message TEXT, tries INTEGER, at INTEGER)', 'sessions (hash TEXT PRIMARY KEY, at INTEGER)', 'owners (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, hash TEXT, tag TEXT)']) this.sql.exec('CREATE TABLE IF NOT EXISTS ' + q);
  }
  meta(k, v) { if (v === undefined) return this.one('SELECT v FROM meta WHERE k = ?', k)?.v; this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, String(v)); }
  // Sign-ins for the owner's page. Only fingerprints of the passes are kept. After 30 wrong tries in an hour, from anywhere, signing in stops until the hour is up.
  async owner(path, b, now = Date.now()) {
    if (path === 'login') {
      let [n, from] = (this.meta('fails') || '0,0').split(',').map(Number); if (now - from > 36e5) { n = 0; from = now; }
      if (n >= 30) return reply({ error: 'Too many wrong tries. Try again in an hour' }, 429);
      if (!b.good) { this.meta('fails', `${n + 1},${from}`); return reply({ error: 'That passphrase is not right' }, 403); }
      this.sql.exec('DELETE FROM sessions WHERE at < ?', now - 365 * DAY); this.sql.exec('INSERT INTO sessions (hash, at) VALUES (?, ?)', b.hash, now); return reply({ in: true });
    }
    if (path === 'who') return reply({ ok: !!this.one('SELECT 1 AS y FROM sessions WHERE hash = ? AND at > ?', b.hash, now - 365 * DAY), phones: this.one(`SELECT COUNT(*) AS n FROM (${PHONES})`).n });
    if (path === 'logout') { this.sql.exec('DELETE FROM sessions WHERE hash = ?', b.hash); this.sql.exec('DELETE FROM owners WHERE hash = ?', b.hash); }
    if (path === 'alert') { this.sql.exec('DELETE FROM owners WHERE endpoint = ?', b.endpoint); if (b.on) this.sql.exec('INSERT INTO owners (endpoint, p256dh, auth, hash, tag) VALUES (?, ?, ?, ?, ?)', b.endpoint, b.p256dh, b.auth, b.hash, b.tag); }
    return reply({ ok: true });
  }
  // Tells the owner about feedback: at once in the day, but at most every 5 minutes, and in the morning for anything overnight.
  async tellOwner(now = Date.now()) {
    const n = +(this.meta('waiting') || 0); if (!n || quiet(now) || now - +(this.meta('told') || 0) < 5 * MIN) return 0;
    const tag = this.env.OWNER_KEY ? await sha('owner:' + this.env.OWNER_KEY) : '', to = [...this.sql.exec('SELECT endpoint FROM owners WHERE tag = ?', tag)], text = this.meta('latest') || '';
    this.meta('waiting', 0); this.meta('told', now); this.meta('latest', '');
    for (const o of to) this.add(o.endpoint, { title: n === 1 ? 'New feedback' : `${n} new feedback messages`, body: text.length > 140 ? text.slice(0, 139) + '…' : text, url: '#owner' }, now);
    if (to.length) await this.ctx.storage.setAlarm(now); return to.length;
  }
  one(q, ...a) { return [...this.sql.exec(q, ...a)][0]; }
  // The app's own key pair, made here the first time and never shown.
  keys() {
    return this.pair ??= (async () => {
      const old = this.one("SELECT v FROM meta WHERE k = 'keys'"); if (old) return JSON.parse(old.v);
      const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
      const v = { pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d } };
      this.sql.exec("INSERT INTO meta (k, v) VALUES ('keys', ?)", JSON.stringify(v)); return v;
    })();
  }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === '/key') return reply({ key: (await this.keys()).pub });
    if (path.startsWith('/owner/')) return this.owner(path.slice(7), await req.json());
    if (path === '/feedback') { this.meta('waiting', +(this.meta('waiting') || 0) + 1); this.meta('latest', (await req.json()).message.slice(0, 200)); return reply({ told: await this.tellOwner() }); }
    if (path === '/check') await this.tellOwner();
    if (path === '/check') {
      const all = { alerts: 0, queued: 0 }, bad = [];
      for (const club of Object.values(CLUBS)) try { const r = await this.check(await file(this.env, 'data.json', club), Date.now(), club); all.alerts += r.alerts; all.queued += r.queued; } catch (e) { bad.push(`${club.id}: ${e.message}`); } // one club failing does not stop the other
      if (bad.length === Object.keys(CLUBS).length) throw new Error(bad.join('. ')); if (bad.length) console.log('Alerts not checked for ' + bad.join()); return reply(all);
    }
    const { endpoint, p256dh, auth, types, ip, club: id = LEEDS.id } = await req.json(), club = CLUBS[id], fan = id !== LEEDS.id;
    if (!types.length) {
      if (fan) this.sql.exec('DELETE FROM fans WHERE club = ? AND endpoint = ?', id, endpoint); else this.sql.exec('DELETE FROM devices WHERE endpoint = ?', endpoint);
      this.sql.exec(`DELETE FROM queue WHERE endpoint = ? AND endpoint NOT IN (${PHONES} UNION SELECT endpoint FROM owners)`, endpoint); return reply({ on: false });
    }
    const known = fan ? this.one('SELECT 1 AS y FROM fans WHERE club = ? AND endpoint = ?', id, endpoint) : this.one('SELECT 1 AS y FROM devices WHERE endpoint = ?', endpoint);
    if (!known) {
      const n = (this.fresh.get(ip) || 0) + 1; if (ip && n > 30) return reply({ error: 'Too many devices from this connection' }, 429); this.fresh.set(ip, n);
      if (this.one('SELECT (SELECT COUNT(*) FROM devices) + (SELECT COUNT(*) FROM fans) AS n').n >= MAX) return reply({ error: 'Alerts are full right now' }, 503);
    }
    if (fan) this.sql.exec('INSERT INTO fans (club, endpoint, p256dh, auth, types) VALUES (?, ?, ?, ?, ?) ON CONFLICT (club, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, types = excluded.types', id, endpoint, p256dh, auth, types.join());
    else this.sql.exec('INSERT INTO devices (endpoint, p256dh, auth, types) VALUES (?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, types = excluded.types', endpoint, p256dh, auth, types.join());
    if (!known) { this.add(endpoint, { title: `${fan ? club.short + ' alerts' : 'Alerts'} are on`, body: 'You can change or stop them in Settings.', url: '#settings', team: id }, Date.now()); await this.ctx.storage.setAlarm(Date.now()); }
    return reply({ on: true });
  }
  add(endpoint, m, now) { this.sql.exec('INSERT INTO queue (endpoint, message, tries, at) VALUES (?, ?, 0, ?)', endpoint, JSON.stringify({ title: m.title, body: m.body, url: m.url, team: m.team }), now); }
  // What has been sent is remembered for each club. Leeds came first, so its keys have no club in front.
  async check(data, now = Date.now(), club = LEEDS) {
    const fan = club !== LEEDS, mine = fan ? club.id + ':' : '', began = fan ? 'started:' + club.id : 'started';
    const first = !this.meta(began), late = quiet(now), found = events(data, now, club), due = [];
    for (const e of found) {
      const key = mine + e.key;
      if (this.one('SELECT 1 AS y FROM seen WHERE key = ?', key)) { if (now % DAY < 6 * MIN) this.sql.exec('UPDATE seen SET at = ? WHERE key = ?', now, key); continue; }
      if (late && !first && e.type !== 'match') continue; // overnight news waits until 8am
      this.sql.exec('INSERT INTO seen (key, at) VALUES (?, ?)', key, now); if (!first) due.push(e);
    }
    if (first) this.meta(began, 1); // what is already in the app is not news
    this.sql.exec('DELETE FROM seen WHERE at < ?', now - 60 * DAY);
    // Someone can follow both clubs, so an alert from any club but the first always names it.
    const msgs = bundle(due).map(m => ({ ...m, team: club.id, title: fan && !m.title.includes(club.short) ? `${club.short}: ${m.title}` : m.title })); let n = 0;
    if (msgs.length) for (const d of [...(fan ? this.sql.exec('SELECT endpoint, types FROM fans WHERE club = ?', club.id) : this.sql.exec('SELECT endpoint, types FROM devices'))]) for (const m of msgs) if (d.types.split(',').includes(m.type)) { this.add(d.endpoint, m, now); n++; }
    if (n) await this.ctx.storage.setAlarm(now);
    return { alerts: msgs.length, queued: n };
  }
  // Sends the queue in small batches, to stay inside the free plan's limit on calls.
  alarm() { return this.send(); } // Cloudflare passes its own details in, so they must not reach send()
  async send(get = fetch, now = Date.now()) {
    this.sql.exec('DELETE FROM queue WHERE at < ? OR endpoint NOT IN (' + PHONES + ' UNION SELECT endpoint FROM owners)', now - 6 * 36e5);
    const jobs = [...this.sql.exec('SELECT q.id, q.endpoint, q.message, q.tries, d.p256dh, d.auth FROM queue q JOIN (SELECT endpoint, MAX(p256dh) AS p256dh, MAX(auth) AS auth FROM (SELECT endpoint, p256dh, auth FROM devices UNION SELECT endpoint, p256dh, auth FROM fans UNION SELECT endpoint, p256dh, auth FROM owners) GROUP BY endpoint) d ON d.endpoint = q.endpoint ORDER BY q.tries, q.id LIMIT ' + BATCH)]; if (!jobs.length) return;
    const keys = await this.keys(); let again = false;
    await Promise.all(jobs.map(async j => {
      let s = 0; try {
        const r = await (0, get)(j.endpoint, { method: 'POST', body: await seal(j.message, j.p256dh, j.auth), headers: { authorization: await pass(j.endpoint, keys, now), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '21600', urgency: 'normal' } });
        s = r.status; await r.body?.cancel();
      } catch (e) { console.log('Alert not sent: ' + e.message); }
      if (s === 404 || s === 410) for (const t of ['devices', 'fans', 'owners']) this.sql.exec(`DELETE FROM ${t} WHERE endpoint = ?`, j.endpoint); // alerts were turned off on that device
      if ((s === 0 || s === 429 || s >= 500) && j.tries < 3) { this.sql.exec('UPDATE queue SET tries = tries + 1 WHERE id = ?', j.id); again = true; return; }
      if (s >= 400 && s !== 404 && s !== 410) console.log(`Alert refused: ${new URL(j.endpoint).hostname} ${s}`);
      this.sql.exec('DELETE FROM queue WHERE id = ?', j.id);
    }));
    if (this.one('SELECT COUNT(*) AS n FROM queue').n) await this.ctx.storage.setAlarm(now + (again ? MIN : 500));
  }
}
