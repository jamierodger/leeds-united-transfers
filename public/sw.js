// Always tries the network first, so news and app updates are fresh. Falls back to the last copy with no signal.
const CACHE = 'leeds-tracker-14', SHELL = ['./', 'data.json', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || /^\/(votes|alerts|feedback|owner)\//.test(u.pathname) || (u.origin !== location.origin && !font)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (font) { const hit = await c.match(e.request); if (hit) return hit; }
    try { const r = await fetch(e.request); if (r.ok || r.type === 'opaque') e.waitUntil(c.put(e.request, r.clone())); return r; }
    catch (err) { const hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./')); if (hit) return hit; throw err; }
  })());
});
// Phone alerts, only for people who turned them on in Settings.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title || 'Leeds Tracker', { body: m.body || '', icon: 'icon-192.png', data: { url: /^#[a-z0-9-]+$/.test(m.url) ? m.url : '#news' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const to = new URL('./' + e.notification.data.url, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async cs => {
    if (cs[0]) try { await cs[0].focus(); await cs[0].navigate(to); return; } catch {}
    await self.clients.openWindow(to);
  }));
});
