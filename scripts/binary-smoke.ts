import { spawnSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PACKS = 'packages/adr/packs';
const SHIPPED_ADRS = 22;
const repository = process.cwd();
const source = resolve(process.argv[2] ?? 'dist/hancrafted');
const problems: string[] = [];

function run(binary: string, args: readonly string[], cwd: string) {
  const result = spawnSync(binary, args, { cwd, encoding: 'utf8' });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

function expectExit(label: string, result: ReturnType<typeof run>): void {
  if (result.code !== 0)
    problems.push(`${label}: exit ${result.code}: ${result.stderr.trim() || result.stdout.trim()}`);
}

function sameBytes(expected: string, actual: string): boolean {
  try {
    return readFileSync(expected).equals(readFileSync(actual));
  } catch {
    return false;
  }
}

function checkPacksList(binary: string, cwd: string): void {
  const listed = run(binary, ['adr', 'packs', 'list'], cwd);
  expectExit('adr packs list', listed);
  const adrLines = listed.stdout.split('\n').filter((line) => /^ {2}H[A-Z]+-\d{3} /.test(line));
  if (adrLines.length !== SHIPPED_ADRS)
    problems.push(`adr packs list: ${adrLines.length} ADRs, expected ${SHIPPED_ADRS}`);
  for (const pack of ['core (required)', 'hmod (optional)']) {
    if (!listed.stdout.includes(pack)) problems.push(`adr packs list: no line for ${pack}`);
  }
}

function checkSyncedFiles(target: string): void {
  const files = readdirSync(join(repository, PACKS, 'adrs'));
  for (const file of files) {
    const written = join(target, '.archgate', 'adrs', file);
    if (!sameBytes(join(repository, PACKS, 'adrs', file), written))
      problems.push(`adr sync: ${written} differs from the pack`);
  }
  if (!sameBytes(join(repository, PACKS, 'rules.d.ts'), join(target, '.archgate', 'rules.d.ts'))) {
    problems.push('adr sync: .archgate/rules.d.ts differs from the pack');
  }
  const link = join(target, '.claude', 'rules', 'hmod-001-source-layout.md');
  if (!lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink())
    problems.push(`adr sync: ${link} is not a symlink`);
}

function smoke(): void {
  const home = mkdtempSync(join(tmpdir(), 'binary-smoke-bin-'));
  const target = mkdtempSync(join(tmpdir(), 'binary-smoke-target-'));
  try {
    const binary = join(home, 'hancrafted');
    copyFileSync(source, binary);
    checkPacksList(binary, target);
    expectExit('adr sync', run(binary, ['adr', 'sync', '--pack', 'hmod'], target));
    checkSyncedFiles(target);
    expectExit('adr sync --check', run(binary, ['adr', 'sync', '--check', '--pack', 'hmod'], target));
  } finally {
    rmSync(home, { recursive: true, force: true });
    rmSync(target, { recursive: true, force: true });
  }
}

smoke();
for (const problem of problems) console.error(`binary smoke: ${problem}`);
console.log(
  problems.length === 0
    ? `binary smoke: ${source} ran from an empty folder`
    : `binary smoke: ${problems.length} problem(s)`,
);
process.exitCode = problems.length === 0 ? 0 : 1;
