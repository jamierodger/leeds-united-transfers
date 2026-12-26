// Feedback from the Settings page. Keeps the message and the time, and nothing about who sent it. Read it on the owner's page (owner.js), or in Cloudflare: D1, leeds-tracker-feedback.
import { newFeedback } from './alerts.js';
const reply = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
export const LONGEST = 1000, A_DAY = 200; // the daily limit keeps junk inside the free plan
export async function feedback(req, env, now = Date.now()) {
  const u = new URL(req.url); if (u.pathname !== '/feedback/send' || req.method !== 'POST') return reply({ error: 'Not found' }, 404);
  const from = req.headers.get('origin'); if (from !== u.origin) return reply({ error: 'Not allowed' }, 403);
  const text = await req.text(); let b; try { b = text.length < 8000 ? JSON.parse(text) : null; } catch { b = null; }
  if (typeof b?.message !== 'string') return reply({ error: 'Message not understood' }, 400);
  const m = b.message.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim();
  if (m.length < 3) return reply({ error: 'Write a message first' }, 400);
  if (m.length > LONGEST) return reply({ error: `Keep it under ${LONGEST} characters` }, 400);
  if (b.website) return reply({ sent: true }); // a hidden box that only automated junk fills in
  if (!(await env.FEEDBACK_LIMIT.limit({ key: req.headers.get('cf-connecting-ip') || 'none' })).success) return reply({ error: 'You have sent a few already. Wait a minute' }, 429);
  const iso = t => new Date(t).toISOString();
  if ((await env.FEEDBACK.prepare('SELECT COUNT(*) AS n FROM feedback WHERE at > ?').bind(iso(now - 864e5)).first()).n >= A_DAY) return reply({ error: 'The feedback box is full today. Try tomorrow' }, 429);
  await env.FEEDBACK.batch([env.FEEDBACK.prepare('INSERT INTO feedback (at, message) VALUES (?, ?)').bind(iso(now), m), env.FEEDBACK.prepare('DELETE FROM feedback WHERE at < ?').bind(iso(now - 365 * 864e5))]);
  await newFeedback(env, m).catch(e => console.log('Owner not told: ' + e.message)); return reply({ sent: true });
}
