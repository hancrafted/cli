import { createHash } from 'node:crypto';
import fs, { mkdirSync, writeFileSync, symlinkSync, mkdtempSync, chmodSync, readdirSync, readFileSync } from 'node:fs';
import path, { join } from 'node:path';
const [skillsDist, scratch] = process.argv.slice(2);
if (!skillsDist || !scratch) {
  console.error('usage: node .audit/u6c5-fix3-legacy-parity.mjs <skills@1.9.1 dist folder> <scratch folder>');
  process.exit(2);
}
const { readLocalLock } = await import(join(skillsDist, '_chunks/remove.mjs'));
const W = path.resolve(import.meta.dirname, '..');
const { legacyFolderHash, collationOf } = await import(W + '/packages/init/src/update/skill-folder.pure.ts');
const collation = collationOf(process.env);
const { folderStates } = await import(W + '/packages/init/src/update/skill-folders.impure.ts');
const { nodeFs } = await import(W + '/packages/host/src/lib/node-fs.impure.ts');
const sha = (d) => createHash('sha256').update(d).digest('hex');
function walk(dir, base) { const out=[]; for (const e of readdirSync(dir,{withFileTypes:true})) { const f=join(dir,e.name); if (e.isDirectory()) { if (e.name==='.git'||e.name==='node_modules') continue; out.push(...walk(f,base)); } else if (e.isFile()) out.push([path.relative(base,f), readFileSync(f)]); } return out; }
const W2 = (d, p, c) => writeFileSync(join(d, p), c);
const cases = {
  plain: () => {}, crlf: (d) => W2(d,'a.md','x\r\ny\r\n'), binary: (d) => W2(d,'b.png', Buffer.from([0x89,0,13,10,255])),
  dotfiles: (d) => { W2(d,'.env','k'); mkdirSync(join(d,'.hidden')); W2(d,'.hidden/x','y'); },
  gitdir: (d) => { mkdirSync(join(d,'.git')); W2(d,'.git/HEAD','x'); },
  nodeModules: (d) => { mkdirSync(join(d,'node_modules')); W2(d,'node_modules/x','1'); },
  pycache: (d) => { mkdirSync(join(d,'__pycache__')); W2(d,'__pycache__/a.pyc','z'); },
  metadata: (d) => W2(d,'metadata.json','{}'),
  gitfile: (d) => W2(d,'.git','gitdir: x'),
  linkInside: (d) => { mkdirSync(join(d,'r')); W2(d,'r/t.md','t'); symlinkSync('r/t.md', join(d,'l.md')); symlinkSync('r', join(d,'ldir')); },
  linkOutside: (d) => symlinkSync('/etc/hosts', join(d,'out')),
  unicode: (d) => { W2(d,'é.md','1'); W2(d,'z.md','2'); W2(d,'Z.md','3'); W2(d,'😀.md','4'); W2(d,'a-b.md','5'); W2(d,'a_b.md','6'); W2(d,'aB.md','7'); W2(d,'10.md','8'); W2(d,'9.md','9'); },
  nested: (d) => { mkdirSync(join(d,'a/b'),{recursive:true}); W2(d,'a/b/c.md','c'); W2(d,'a.md','a'); W2(d,'a-.md','x'); },
  unreadable: (d) => { W2(d,'secret','s'); chmodSync(join(d,'secret'),0); },
  backslash: (d) => W2(d,'a\\b.md','bs'),
  emptyFile: (d) => W2(d,'e',''),
};
const cwd = mkdtempSync(join(scratch, 'legacy-parity-'));
const lock = { version: 1, skills: {} };
for (const [name, make] of Object.entries(cases)) {
  const d = join(cwd, '.agents/skills', name.toLowerCase()); mkdirSync(d, { recursive: true }); W2(d,'SKILL.md','---\nname: x\n---\n'); make(d);
  let cand; try { cand = legacyFolderHash(walk(d,d), sha, collation); } catch { cand = 'x'; }
  lock.skills[name] = { source: 's', sourceType: 'github', computedHash: cand };
}
writeFileSync(join(cwd,'skills-lock.json'), JSON.stringify(lock));
const real = await readLocalLock(cwd);
const ours = folderStates({ fs: nodeFs, cwd, sha256: sha, collation }, { version1: true, skills: new Map(Object.entries(lock.skills).map(([n,e]) => [n, { hash: e.computedHash, synced: false }])) });
let bad = 0;
for (const name of Object.keys(cases)) {
  const r = real.skills[name].computedHash ? 'tracked' : 'modified'; const o = ours.get(name).state;
  if (r !== o) bad++;
  console.log(`${r === o ? 'same' : 'DIFF'} ${name.padEnd(12)} real=${r} ours=${o}`);
}
console.log(bad === 0 ? 'ALL SAME' : `${bad} DIFF`);
process.exitCode = bad === 0 ? 0 : 1;
