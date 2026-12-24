// Local app: shows the page and checks the news every 3 hours while it is running.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { collect } from './collect.mjs';
const PORT = process.env.PORT || 4919, TYPES = { '/index.html': 'text/html', '/data.json': 'application/json', '/manifest.webmanifest': 'application/manifest+json', '/sw.js': 'text/javascript', '/icon-180.png': 'image/png', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png', '/icon-maskable.png': 'image/png' };
let busy = null; const go = () => busy ??= collect().catch(e => console.error(e)).finally(() => { busy = null; });
http.createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname.replace(/^\/$/, '/index.html');
  if (p === '/refresh' && q.method === 'POST') { if (q.headers['x-tracker'] !== '1') return r.writeHead(403).end(); await go(); return r.writeHead(204).end(); }
  if (!TYPES[p]) return r.writeHead(404).end('Not found');
  try { const b = await readFile(new URL('../public' + p, import.meta.url)); r.writeHead(200, { 'content-type': TYPES[p] + (p.endsWith('.png') ? '' : '; charset=utf-8'), 'cache-control': 'no-store' }).end(b); } catch { r.writeHead(404).end('Not found'); }
}).listen(PORT, '127.0.0.1', () => console.log(`Open http://localhost:${PORT}`));
go(); setInterval(go, 3 * 36e5);
