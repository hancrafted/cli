// Parity gate: `hancrafted markdown` must answer byte-for-byte like the published `mh`
// it replaces, on every repo that uses it. Usage: node scripts/parity-markdown.ts [binary]
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const binary = resolve(process.argv[2] ?? 'dist/hancrafted');
const dev = join(homedir(), 'Developer');
// The baseline is mh 0.0.7 at the imported markdown-harness commit, run from source.
const BASELINE = join(dev, 'markdown-harness/src/packages/cli/cli.ts');
const corpora = [
  { repo: 'markdown-harness', scope: [] },
  { repo: 'typescript-ai-harness', scope: [] },
  { repo: 'skills', scope: ['--root', 'skills', '--config', 'skills/markdown-harness.config.yaml'] },
];
const cases = [
  { mh: ['check'], hancrafted: ['check'] },
  { mh: ['frontmatter', 'check'], hancrafted: ['check', '--frontmatter'] },
  { mh: ['body-structure', 'check'], hancrafted: ['check', '--body'] },
  { mh: ['query', 'README.md'], hancrafted: ['query', 'README.md'] },
];

function answer(command: string, args: readonly string[], cwd: string) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

let failures = 0;
let compared = 0;
for (const { repo, scope } of corpora) {
  const cwd = join(dev, repo);
  for (const { mh, hancrafted } of cases) {
    const scoped = mh[0] === 'query' || mh[1] === 'query' ? [] : scope;
    const expected = answer(process.execPath, [BASELINE, ...mh, ...scoped], cwd);
    const actual = answer(binary, ['markdown', ...hancrafted, ...scoped], cwd);
    const same = JSON.stringify(expected) === JSON.stringify(actual);
    compared += 1;
    if (!same) failures += 1;
    console.log(`${same ? 'same' : 'DIFF'}  ${repo}  mh ${mh.join(' ')}  (exit ${expected.code} vs ${actual.code})`);
  }
}
console.log(`${compared}/${corpora.length * cases.length} compared, ${failures} differ`);
process.exitCode = failures === 0 && compared === corpora.length * cases.length ? 0 : 1;
