// The app opens from its saved copy straight away, and fetches any newer version in the background for next time.
// The news is always asked for fresh. If that takes over 2.5 seconds, or there is no signal, the last copy is shown.
const CACHE = 'our-end-40', SHELL = ['./', 'data.json', 'manifest.webmanifest', 'icon-192.png', 'team.json', 'history.json', 'careers.json', 'games.json', 'contracts.json', 'fonts/gabarito.woff2', 'fonts/hanken.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Pages from before our-end-9 cannot refresh themselves when a new version arrives, so they are reopened from here. Newer pages do it in index.html.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(async ks => {
  const old = ks.some(k => /^(leeds-tracker-\d+|our-end-[1-8])$/.test(k));
  await Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))); await self.clients.claim();
  if (old) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || /^\/(?:boro\/)?(votes|league|alerts|feedback|owner)\//.test(u.pathname) || (u.origin !== location.origin && !font)) return;
  const page = e.request.mode === 'navigate' && u.pathname === new URL('./', self.registration.scope).pathname, news = u.pathname.endsWith('/data.json'), key = page ? './' : e.request;
  const cache = caches.open(CACHE), get = async () => { const c = await cache, r = await fetch(e.request); if (r.ok || r.type === 'opaque') await c.put(key, r.clone()); return r; };
  const saved = () => cache.then(c => c.match(key, { ignoreSearch: !font }));
  if (font) { e.respondWith(saved().then(hit => hit || get())); return; }
  const fresh = get(); e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    if (page) { const hit = await saved(); if (hit) return hit; }
    if (news) { const slow = new Promise(ok => setTimeout(ok, 2500)).then(saved).then(hit => hit || fresh); return Promise.race([fresh.catch(async err => { const hit = await saved(); if (hit) return hit; throw err; }), slow]); }
    try { return await fresh; } catch (err) { const hit = await saved(); if (hit) return hit; throw err; }
  })());
});
// Phone alerts, only for people who turned them on in Settings.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title || 'Our End', { body: m.body || '', icon: m.team === 'boro' ? 'boro/icon-192.png' : 'icon-192.png', data: { url: (/^[a-z]+$/.test(m.team) ? '?alert=' + m.team : '') + (/^#[a-z0-9-]+$/.test(m.url) ? m.url : '#news') } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const to = new URL('./' + e.notification.data.url, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async cs => {
    if (cs[0]) try { await cs[0].focus(); await cs[0].navigate(to); return; } catch {}
    await self.clients.openWindow(to);
  }));
});
