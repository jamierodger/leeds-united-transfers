// Proves that a change to the code changes nothing for Leeds. Usage: node tools/compare/run.mjs <folder with the old copy> [stored news file ...]
// The old copy can be made with: git worktree add ../old before-boro
// Both copies read the same stored stories, with the same pretend internet and a stopped clock. Everything they save, show, ask for and send is compared.
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''), [old, ...given] = process.argv.slice(2); if (!old) { console.error('Say where the old copy is'); process.exit(2); }
const files = given.length ? given : [join(here, 'data/state.json')], box = mkdtempSync(join(tmpdir(), 'compare-')), PARTS = ['src', 'worker', 'config', 'clubs', 'data', 'public', 'package.json'];
const copy = (from, name) => { const to = join(box, name); for (const p of PARTS) try { cpSync(join(from, p), join(to, p), { recursive: true }); } catch (e) { if (e.code !== 'ENOENT') throw e; } return to; };
const A = copy(old, 'a'), B = copy(here, 'b'), one = join(here, 'tools/compare/one.mjs');
const diff = (a, b, path = '', out = []) => { if (out.length > 20 || a === b) return out; if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') { out.push(`${path}: ${JSON.stringify(a)?.slice(0, 160)}  ->  ${JSON.stringify(b)?.slice(0, 160)}`); return out; } if (JSON.stringify(Object.keys(a)) !== JSON.stringify(Object.keys(b)) && !Array.isArray(a)) out.push(`${path}: keys differ`); for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], path + '/' + k, out); return out; };
let bad = 0;
for (const file of files) for (const hours of [1, 13.7, 46]) {
  // Every pattern the code uses is written down as well on the first pass. That is slow, so only once.
  const [x, y] = await Promise.all([A, B].map((root, i) => new Promise((ok, no) => { const out = join(box, i + '.json'); execFile(process.execPath, [one, root, file, hours, out, ...(hours === 1 && file === files[0] ? ['patterns'] : [])], { maxBuffer: 1e9 }, (e, _, err) => e ? no(new Error(err)) : ok(JSON.parse(readFileSync(out)))); }))), d = diff(x, y); bad += d.length;
  console.log(`${d.length ? '✗' : '✓'} ${file.split('/').pop()} +${hours}h: ${x.stored.state.reports.length} stored and ${x.fresh.state.reports.length} re-read stories, ${x.fresh.app.players.length} links, ${x.rules.length} headlines, ${x.calls.length} requests, ${x.patterns.length} patterns, ${x.alerts.flat().length} alerts${d.length ? '\n  ' + d.join('\n  ') : ', all identical'}`);
}
rmSync(box, { recursive: true, force: true }); process.exitCode = bad ? 1 : 0;
