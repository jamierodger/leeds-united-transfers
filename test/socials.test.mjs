import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { handle, lookupSocials, updateSocials, instagramFor } from '../src/socials.mjs';
const c = (v, x = {}) => ({ rank: 'normal', mainsnak: { datavalue: { value: v } }, ...x }), DAY = 864e5, now = Date.parse('2026-12-27T19:00Z');
const page = (t, ...a) => ({ sitelinks: { enwiki: { title: t } }, claims: { P2003: a } }), site = (...e) => async () => Response.json({ entities: Object.fromEntries(e.map((x, i) => ['Q' + i, x])) });
test('Instagram: one clear account, never an old, odd or doubtful one', () => {
  assert.equal(handle({ P2003: [c('new_club')] }), 'new_club'); assert.equal(handle({}), null);
  assert.equal(handle({ P2003: [c('old', { qualifiers: { P582: [{}] } }), c('now')] }), 'now'); assert.equal(handle({ P2003: [c('a'), c('b')] }), null);
  assert.equal(handle({ P2003: [c('a'), c('b', { rank: 'preferred' })] }), 'b'); assert.equal(handle({ P2003: [c('"><script>')] }), null);
  assert.equal(handle({ P2003: [c('a'), c('b', { qualifiers: { P1552: [{ datavalue: { value: { id: 'Q28378282' } } }] } })] }), 'b');
});
test('Instagram: checked names win, and a new name must stay the same for a week', async () => {
  const state = { book: { a: { name: 'New Signing', page: 'New Signing', status: 'here' }, b: { name: 'Tarik Muharemovic', page: 'Tarik Muharemović', status: 'here' } } }, [a, b] = Object.values(state.book);
  assert.equal(instagramFor(b, state, now), 'tarik.muharemovic'); assert.equal(instagramFor(a, state, now), null);
  await updateSocials(state, { f: site(page('New Signing', c('signing9'))), now }); assert.equal(instagramFor(a, state, now), null); assert.equal(instagramFor(a, state, now + 8 * DAY), 'signing9');
  await updateSocials(state, { f: site(page('New Signing', c('hoax'))), now: now + 8 * DAY }); assert.equal(instagramFor(a, state, now + 9 * DAY), null);
  await updateSocials(state, { f: async () => new Response('', { status: 500 }), now: now + 10 * DAY }); assert.equal(state.instagram.found['New Signing'].name, 'hoax');
  await assert.rejects(lookupSocials(['X'], async () => new Response('', { status: 429 }), async () => {}), /429/);
});
test('Instagram: the page only frames instagram.com, and only after a yes', () => {
  const p = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), list = JSON.parse(readFileSync(new URL('../config/instagram.json', import.meta.url))).players;
  assert.match(p, /insta:false/); assert.equal((p.match(/<iframe/g) || []).length, 1); assert.match(p, /e\.origin!=='https:\/\/www\.instagram\.com'/);
  for (const h of Object.values(list)) assert.match(h, /^[a-z0-9_.]{1,30}$/); assert.equal(new Set(Object.values(list)).size, Object.keys(list).length);
});
