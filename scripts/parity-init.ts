import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { PARITY_PINS, run } from './parity-checkouts.ts';
import {
  allowlistProblems,
  type Allowed,
  judge,
  type Report,
  reportDifferences,
  type Tree,
  type TreeEntry,
  treeDifferences,
} from './parity-init-diff.ts';
import { snapshotTree } from './tree-snapshot.ts';

export const BASELINE_FILE = 'scripts/parity-init.baseline.json';
export const RENDER_UMASK = 0o022;

export interface Rendered {
  tree: Tree;
  report: Report;
}

export interface Baseline {
  source: { repository: string; commit: string };
  report: Report;
  tree: [string, TreeEntry][];
}

export function render(command: string, args: readonly string[], scratch: string): Rendered {
  const project = join(scratch, 'project');
  const out = join(scratch, 'render');
  mkdirSync(project);
  process.umask(RENDER_UMASK);
  run(command, [...args, out], project);
  const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8')) as Report;
  return { tree: snapshotTree(join(out, 'target')), report };
}

function readBaseline(path: string): Rendered {
  const rewrite = 'rewrite it with node scripts/parity-init-baseline.ts';
  if (!existsSync(path)) throw new Error(`no baseline at ${path}; write it with node scripts/parity-init-baseline.ts`);
  const { source, report, tree } = JSON.parse(readFileSync(path, 'utf8')) as Partial<Baseline>;
  const { repository, commit } = PARITY_PINS.typescriptAiHarness;
  const rendered = `${source?.repository} at ${source?.commit}`;
  if (rendered !== `${repository} at ${commit}`) {
    throw new Error(`${path} holds a render of ${rendered}, not of the pinned ${repository} at ${commit}; ${rewrite}`);
  }
  if (tree === undefined || report === undefined) throw new Error(`${path} holds no tree or no report; ${rewrite}`);
  return { tree: new Map(tree), report };
}

interface Inputs {
  binary: string;
  allowlistFile: string;
  baselineFile: string;
}

function compare({ binary, allowlistFile, baselineFile }: Inputs, scratch: string): number {
  const old = readBaseline(baselineFile);
  const allowlist = JSON.parse(readFileSync(allowlistFile, 'utf8')) as Allowed[];
  const problems = allowlistProblems(allowlist);
  const fresh = render(binary, ['init', 'render'], scratch);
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

function main(): void {
  const inputs = {
    binary: resolve(process.argv[2] ?? 'dist/hancrafted'),
    allowlistFile: resolve(process.argv[3] ?? 'scripts/parity-init.allowlist.json'),
    baselineFile: resolve(process.argv[4] ?? BASELINE_FILE),
  };
  const scratch = mkdtempSync(join(tmpdir(), 'parity-init-'));
  try {
    process.exitCode = compare(inputs, scratch);
  } catch (error) {
    console.error(`parity-init: ${(error as Error).message}`);
    process.exitCode = 1;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (import.meta.main) main();
