// Prototype: 3-way classification of tool-owned files. base = manifest hash, or git first-added blob (bootstrap).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
const [repo, render, manifestPath] = process.argv.slice(2);
const sha = (t) => createHash('sha256').update(t).digest('hex');
const report = JSON.parse(fs.readFileSync(`${render}/report.json`, 'utf8'));
const manifest = manifestPath && fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : undefined;
const git = (...a) => { try { return execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return undefined; } };
function baseHash(path) {
  if (manifest) return manifest.parts[`file:${path}`];
  const added = git('log', '--diff-filter=A', '--format=%H', '--', path)?.trim().split('\n').pop();
  if (!added) return undefined;
  const blob = git('show', `${added}:${path}`);
  return blob === undefined ? undefined : sha(blob);
}
function decide(owner, current, desired, base) {
  if (current === desired) return 'same';
  if (current === undefined) return base === undefined ? 'create' : (owner === 'tool' ? 'conflict:deleted' : 'keep:deleted');
  const prov = base === undefined ? 'unknown' : sha(current) === base ? 'ours' : 'theirs';
  if (owner === 'seeded') return prov === 'ours' ? 'offer' : 'keep';
  return prov === 'ours' ? 'replace' : `conflict:${prov}`;
}
const out = {}; const parts = {};
for (const f of report.files.filter((f) => f.owner === 'tool' || f.owner === 'seeded')) {
  const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : undefined);
  const current = read(`${repo}/${f.path}`), desired = read(`${render}/target/${f.path}`);
  const d = decide(f.owner, current, desired, baseHash(f.path));
  (out[d] ??= []).push(f.path);
  const b = baseHash(f.path);
  if (['same','replace','create'].includes(d)) parts[`file:${f.path}`] = sha(desired); else if (b !== undefined) parts[`file:${f.path}`] = b; // never record content update did not write
}
for (const [k, v] of Object.entries(out)) console.log(k, v.length, k === 'same' ? '' : v.join(' '));
if (process.env.WRITE) fs.writeFileSync(process.env.WRITE, JSON.stringify({ schema: 1, parts }, null, 2));
