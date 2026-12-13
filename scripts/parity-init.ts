import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  allowlistProblems,
  type Allowed,
  judge,
  type Report,
  reportDifferences,
  type Tree,
  treeDifferences,
} from './parity-init-diff.ts';
import { snapshotTree } from './tree-snapshot.ts';

const binary = resolve(process.argv[2] ?? 'dist/hancrafted');
const oldRoot = process.env.TYPESCRIPT_AI_HARNESS_ROOT ?? join(homedir(), 'Developer', 'typescript-ai-harness');
const allowlistFile = resolve(process.argv[3] ?? 'scripts/parity-init.allowlist.json');
const scratch: string[] = [];

function temporary(prefix: string): string {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  scratch.push(folder);
  return folder;
}

function run(command: string, args: readonly string[], cwd: string): void {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited ${result.status}:\n${result.stderr}${result.stdout}`);
  }
}

function runnableOldRoot(): string {
  if (!existsSync(join(oldRoot, 'bin', 'typescript-ai-harness.mjs'))) throw new Error(`no checkout at ${oldRoot}`);
  if (existsSync(join(oldRoot, 'node_modules', 'tsx'))) return oldRoot;
  const copy = join(temporary('parity-init-old-'), 'checkout');
  cpSync(oldRoot, copy, { recursive: true, filter: (path) => !/[\\/](\.git|node_modules|dist)([\\/]|$)/.test(path) });
  run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], copy);
  return copy;
}

interface Rendered {
  tree: Tree;
  report: Report;
}

function renderWith(command: string, args: readonly string[], project: string): Rendered {
  const out = join(temporary('parity-init-out-'), 'render');
  run(command, [...args, out], project);
  const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8')) as Report;
  return { tree: snapshotTree(join(out, 'target')), report };
}

function main(): number {
  const allowlist = JSON.parse(readFileSync(allowlistFile, 'utf8')) as Allowed[];
  const problems = allowlistProblems(allowlist);
  const project = temporary('parity-init-project-');
  const old = renderWith(
    process.execPath,
    [join(runnableOldRoot(), 'bin', 'typescript-ai-harness.mjs'), 'render'],
    project,
  );
  const fresh = renderWith(binary, ['init', 'render'], project);
  const differences = [...treeDifferences(old.tree, fresh.tree), ...reportDifferences(old.report, fresh.report)];
  const { unallowed, unused, allowed } = judge(differences, allowlist);
  for (const { difference, reason } of allowed) console.log(`allowed  ${difference}  (${reason})`);
  for (const difference of unallowed) console.error(`DIFF     ${difference}`);
  for (const entry of unused) console.error(`UNUSED   ${entry.difference}: no render differs this way any more`);
  for (const problem of problems) console.error(`ALLOWLIST ${problem}`);
  const failed = unallowed.length + unused.length + problems.length;
  console.log(
    `parity-init: ${old.tree.size} files in the old render, ${fresh.tree.size} in the new; ${differences.length} differences, ${allowed.length} allowed, ${failed} problems`,
  );
  return failed === 0 ? 0 : 1;
}

try {
  process.exitCode = main();
} finally {
  for (const folder of scratch) rmSync(folder, { recursive: true, force: true });
}
