import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { expect } from 'vitest';

function dropGitVariablesACommitHookExports(): void {
  for (const name of Object.keys(process.env)) if (name.startsWith('GIT_')) delete process.env[name];
}
dropGitVariablesACommitHookExports();
export const CLI = path.join(import.meta.dirname, 'drive.ts');
export const LOCK = path.join(import.meta.dirname, 'worktree', 'lock.fixture.ts');
export const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();
export const drive = (cwd: string, ...args: string[]) =>
  spawnSync(process.execPath, [CLI, 'worktree', ...args], {
    cwd,
    encoding: 'utf8',
  });
export const driveAsync = (cwd: string, ...args: string[]): Promise<{ status: number | null; out: string }> =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, 'worktree', ...args], { cwd });
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (out += chunk));
    child.on('close', (status) => resolve({ status, out }));
  });
export const CONFIG = (lock: string) =>
  [
    'worktree:',
    '  dir: .trees',
    '  baseBranch: main',
    '  invoke: drive worktree',
    '  install: [touch installed]',
    '  preflight: echo preflight-ran > ../preflight-$(basename $PWD).txt',
    `  lock: ${lock}`,
    '  beforeRemove: ["echo before $DRIVE_BRANCH > $DRIVE_ROOT/before.txt"]',
    '  afterMerge: ["echo $DRIVE_BASE $DRIVE_BRANCH > $DRIVE_ROOT/merged.txt"]',
    '  afterRemove: ["echo after > $DRIVE_ROOT/after.txt"]',
  ].join('\n');
export function fixture(lock = LOCK) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'drive-cli-')));
  const origin = path.join(root, 'origin.git');
  const main = path.join(root, 'main');
  git(root, 'init', '-q', '--bare', '-b', 'main', origin);
  git(root, 'clone', '-q', origin, main);
  git(main, 'config', 'user.name', 't');
  git(main, 'config', 'user.email', 't@t');
  mkdirSync(path.join(main, 'docs', 'agents', 'skill-home', 'drive'), { recursive: true });
  writeFileSync(path.join(main, 'docs', 'agents', 'skill-home', 'drive', 'project.yml'), CONFIG(lock));
  writeFileSync(path.join(main, '.gitignore'), '.trees\ninstalled\nbefore.txt\nafter.txt\nmerged.txt\n');
  writeFileSync(path.join(main, 'a.txt'), 'a');
  git(main, 'add', '.');
  git(main, 'commit', '-qm', 'init');
  git(main, 'push', '-q', 'origin', 'main');
  return { root, main, trees: path.join(main, '.trees') };
}
export const PASSING_REPORT = '## Acceptance criteria\n- [x] built — evidence\n';
export function writeReport(main: string, branch: string, text: string): void {
  const [parent, task] = branch.split('--');
  const file = path.join(main, '.scratch', parent?.split('/').pop() ?? '', `${task}.report.md`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}
export function task(main: string, branch: string, base: string | null): string {
  if (branch.includes('--')) writeReport(main, branch, PASSING_REPORT);
  const file = `${branch.replaceAll('/', '-')}.txt`;
  const result = drive(main, 'new', branch, ...(base === null ? [] : ['--base', base]));
  expect(result.status).toBe(0);
  const tree = path.join(main, '.trees', branch.replaceAll('/', '-'));
  writeFileSync(path.join(tree, file), file);
  git(tree, 'add', '.');
  git(tree, 'commit', '-qm', `add ${file}`);
  return tree;
}
export const driveGroup = (cwd: string, group: string[], env: NodeJS.ProcessEnv = process.env) =>
  spawnSync(process.execPath, [CLI, ...group], { cwd, encoding: 'utf8', env });
export const stubbedGh = (views: object[]) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'drive-gh-'));
  const state = path.join(dir, 'count');
  writeFileSync(state, '0');
  views.forEach((view, index) => writeFileSync(path.join(dir, `view${index}.json`), JSON.stringify(view)));
  writeFileSync(
    path.join(dir, 'gh'),
    `#!/bin/sh\n[ "$1" = api ] && { echo '[[]]'; exit 0; }\nn=$(cat ${state})\nlast=${views.length - 1}\n[ "$n" -gt "$last" ] && n=$last\ncat ${dir}/view$n.json\necho $((n + 1)) > ${state}\n`,
    { mode: 0o755 },
  );
  return { ...process.env, PATH: `${dir}:${process.env.PATH}` };
};
export const watch = (views: object[]) => {
  const { main } = fixture();
  return driveGroup(main, ['pr', 'watch', '7', '--poll-milliseconds', '10'], stubbedGh(views));
};
export const readyFixture = (gh: { base?: string; failing?: boolean; body?: string } = {}) => {
  const { main, root } = fixture();
  drive(main, 'new', 'feat/x');
  const tree = path.join(main, '.trees', 'feat-x');
  git(tree, 'push', '-q', 'origin', 'feat/x');
  mkdirSync(path.join(main, '.scratch', 'x'), { recursive: true });
  writeFileSync(path.join(main, '.scratch', 'x', 'review.md'), '## Contradictions\n\nnone\n');
  const dir = mkdtempSync(path.join(tmpdir(), 'drive-gh-'));
  writeFileSync(
    path.join(dir, 'gh'),
    `#!/bin/sh\n${gh.failing === true ? 'echo gh is down >&2; exit 1\n' : ''}case "$*" in\n*headRefName*) echo feat/x;;\n*baseRefName*) echo ${gh.base ?? 'main'};;\n*body*) echo '${gh.body ?? '## Intent drift\\n\\nnone'}';;\n*) echo "gh $*" >> ` +
      path.join(dir, 'calls') +
      ';;\nesac\n',
    { mode: 0o755 },
  );
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}` };
  return { main, root, tree, env, calls: path.join(dir, 'calls') };
};
export const reviewFixture = (section: string) => {
  const { main } = fixture();
  writeFileSync(path.join(main, 'rule.md'), 'Always run the check.\n');
  git(main, 'add', 'rule.md');
  git(main, 'commit', '-qm', 'rule');
  const file = path.join(main, 'report.md');
  writeFileSync(file, `Reviewed: ${git(main, 'rev-parse', 'HEAD').trim()}\n\n${section}`);
  return { main, file };
};
export const GOOD_PAIR = '- "Always run" (rule.md:1) vs "run the check" (rule.md:1)';
export const advanceBase = (main: string) => {
  writeFileSync(path.join(main, 'b.txt'), 'b');
  git(main, 'add', '.');
  git(main, 'commit', '-qm', 'base moves');
  git(main, 'push', '-q', 'origin', 'main');
};
export const open = { state: 'OPEN', mergeCommit: null, reviews: [], comments: [] };
