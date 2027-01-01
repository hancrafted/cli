import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { churnedFiles } from './template-churn.ts';
import { snapshotTree } from './tree-snapshot.ts';

const OXFMT = resolve('node_modules/oxfmt/bin/oxfmt');
const PROBE = '.fixed-point-probe.json';
const entry = resolve(process.argv[2] ?? 'dist/hancrafted');
const command = entry.endsWith('.ts') ? [process.execPath, entry] : [entry];

interface Ran {
  code: number | null;
  text: string;
}

function spawned(program: string, args: readonly string[], cwd: string): Ran {
  const result = spawnSync(program, args, { cwd, encoding: 'utf8' });
  return { code: result.status, text: `${result.stdout}${result.stderr}`.trim() };
}

const hancrafted = (args: readonly string[], cwd: string): Ran =>
  spawned(command[0], [...command.slice(1), ...args], cwd);

const oxfmt = (args: readonly string[], cwd: string): Ran => spawned(process.execPath, [OXFMT, ...args], cwd);

function main(): number {
  const parent = mkdtempSync(join(tmpdir(), 'template-fixed-point-'));
  try {
    const render = hancrafted(['init', 'render', parent], parent);
    if (render.code !== 0) return fail(`init render: exit ${render.code}: ${render.text}`);
    const formatted = join(parent, 'formatted');
    cpSync(join(parent, 'target'), formatted, { recursive: true, verbatimSymlinks: true });
    writeFileSync(join(formatted, PROBE), '{"a":1}');
    const format = oxfmt(['--write', '.'], formatted);
    if (format.code !== 0) return fail(`oxfmt --write: exit ${format.code}: ${format.text}`);
    const after = snapshotTree(formatted);
    if (after.get(PROBE)?.text === '{"a":1}')
      return fail('oxfmt did not format the probe file, so it formatted nothing');
    const churned = churnedFiles(snapshotTree(join(parent, 'target')), after);
    if (churned.length === 0) return pass();
    return fail(`not an oxfmt fixed point: ${churned.join(', ')}`);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

function fail(message: string): number {
  console.error(`template fixed point: ${message}`);
  return 1;
}

function pass(): number {
  console.log('template fixed point: every file init renders is unchanged by oxfmt');
  return 0;
}

process.exitCode = main();
