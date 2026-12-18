import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const binary = resolve(process.argv[2] ?? 'dist/hancrafted');
const parityRoot = process.env.HANCRAFTED_PARITY_ROOT ?? join(homedir(), 'Developer');
const BASELINE = join(parityRoot, 'markdown-harness/src/packages/cli/cli.ts');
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
  const cwd = join(parityRoot, repo);
  for (const { mh, hancrafted } of cases) {
    const scoped = mh[0] === 'query' || mh[1] === 'query' ? [] : scope;
    const expected = answer(process.execPath, [BASELINE, ...mh, ...scoped], cwd);
    const actual = answer(binary, ['markdown', ...hancrafted, ...scoped], cwd);
    const ran = expected.code !== null && actual.code !== null;
    const same = JSON.stringify(expected) === JSON.stringify(actual);
    if (ran) compared += 1;
    if (ran && !same) failures += 1;
    const verdict = ran ? (same ? 'same' : 'DIFF') : 'NORUN';
    console.log(`${verdict}  ${repo}  mh ${mh.join(' ')}  (exit ${expected.code} vs ${actual.code})`);
  }
}
console.log(`${compared}/${corpora.length * cases.length} compared, ${failures} differ`);
process.exitCode = failures === 0 && compared === corpora.length * cases.length ? 0 : 1;
