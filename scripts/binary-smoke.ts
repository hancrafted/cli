import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { projectProblems } from './binary-smoke-project.ts';
import { invoke, platformShape, run, withoutVariables, withToolsOnPath, writeStubTool } from './binary-smoke-tools.ts';
import { treeDifferences } from './parity-init-diff.ts';
import { commandProblems, verifyCommands } from './sign-binary.ts';
import { snapshotTree } from './tree-snapshot.ts';

const PACKS = 'packages/adr/packs';
const SHIPPED_ADRS = 27;
const UNRELEASED = /hdoc|harness-doc/i;
const repository = process.cwd();
const source = resolve(process.argv[2] ?? 'dist/hancrafted');
const problems: string[] = [];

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
  const adrLines = listed.stdout.split('\n').filter((line) => /^ {2}[A-Z]+-\d{3} /.test(line));
  if (adrLines.length !== SHIPPED_ADRS)
    problems.push(`adr packs list: ${adrLines.length} ADRs, expected ${SHIPPED_ADRS}`);
  for (const pack of ['core (required)', 'hmod (optional)', 'evl (optional)']) {
    if (!listed.stdout.includes(pack)) problems.push(`adr packs list: no line for ${pack}`);
  }
  for (const args of [
    ['adr', 'packs', 'list'],
    ['adr', '--help'],
    ['init', '--help'],
    ['update', '--help'],
  ]) {
    const answer = run(binary, args, cwd);
    if (UNRELEASED.test(answer.stdout + answer.stderr)) problems.push(`${args.join(' ')}: offers the unreleased pack`);
  }
}

function checkRunsGivenLines(binary: string, cwd: string): void {
  const args = ['-e', 'console.log(process.argv.slice(-2).join())', 'folder', '2'];
  const answer = invoke({ command: binary, args, cwd, env: { ...process.env, BUN_BE_BUN: '1' } });
  if (answer.stdout.trim() !== 'folder,2')
    problems.push(`-e with BUN_BE_BUN, which a check of a script needs: exit ${answer.code}: ${answer.stderr.trim()}`);
}

function unreleasedIn(target: string): string[] {
  const written = ['.archgate/adrs', '.claude/rules'].flatMap((folder) =>
    readdirSync(join(target, folder)).map((file) => `${folder}/${file}`),
  );
  const config = '.archgate/config.json';
  const registered = UNRELEASED.test(readFileSync(join(target, config), 'utf8')) ? [config] : [];
  return [...written.filter((path) => UNRELEASED.test(path)), ...registered];
}

function checkUnreleasedRefused(binary: string, cwd: string): void {
  mkdirSync(join(cwd, PACKS), { recursive: true });
  writeFileSync(join(cwd, PACKS, 'packs.json'), 'x\n');
  const refused = run(binary, ['adr', 'sync', '--pack', 'hdoc'], cwd);
  if (refused.code !== 2 || !refused.stderr.includes('unknown optional ADR pack "hdoc"'))
    problems.push(`adr sync --pack hdoc beside a planted packs.json: exit ${refused.code}: ${refused.stderr.trim()}`);
}

function checkSyncedFiles(target: string): void {
  const files = readdirSync(join(repository, PACKS, 'adrs')).filter((file) => !UNRELEASED.test(file));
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
  problems.push(...unreleasedIn(target).map((path) => `adr sync: delivered ${path} of the unreleased pack`));
}

const SEMVER_LINE = /^\d+\.\d+\.\d+\n$/;
const MARKDOWN_USAGE_LEAD = 'usage: hancrafted markdown';

function checkSurface(binary: string, cwd: string): void {
  const entry = join(repository, 'packages/cli/src/main.ts');
  const fromSource = run(process.execPath, [entry, '--version'], cwd);
  for (const args of [['--version'], ['version']]) {
    const answer = run(binary, args, cwd);
    expectExit(args.join(' '), answer);
    if (!SEMVER_LINE.test(answer.stdout) || answer.stdout !== fromSource.stdout)
      problems.push(
        `${args.join(' ')}: printed ${JSON.stringify(answer.stdout)}, source prints ${JSON.stringify(fromSource.stdout)}`,
      );
  }
  const help = run(binary, ['markdown', '--help'], cwd);
  expectExit('markdown --help', help);
  if (!help.stdout.startsWith(MARKDOWN_USAGE_LEAD))
    problems.push(`markdown --help: does not open with '${MARKDOWN_USAGE_LEAD}'`);
  if (/\bmh\b/.test(help.stdout)) problems.push('markdown --help: still names mh');
}

const EVAL_USAGE_LEAD = 'usage: hancrafted eval';

function checkEval(binary: string, cwd: string): void {
  const help = run(binary, ['eval', '--help'], cwd);
  expectExit('eval --help', help);
  if (!help.stdout.startsWith(EVAL_USAGE_LEAD)) problems.push(`eval --help: does not open with '${EVAL_USAGE_LEAD}'`);
  const missing = run(binary, ['eval', 'fake-cli'], cwd);
  if (
    missing.code !== 1 ||
    !missing.stderr.replaceAll('\\', '/').includes('no evals/skills/fake-cli/promptfooconfig.yaml')
  )
    problems.push(`eval fake-cli in an empty folder: exit ${missing.code}: ${missing.stderr.trim()}`);
}

const STUBBED_TOOLS = ['npm', 'npx', 'gh', 'node'];

interface Installed {
  tree: ReturnType<typeof snapshotTree>;
  calls: string;
  code: number | null;
  stderr: string;
}

function installInto(command: string, args: readonly string[], tools: string): Installed {
  const parent = mkdtempSync(join(tmpdir(), 'binary-smoke-init-'));
  const target = join(parent, 'project');
  mkdirSync(target);
  const log = join(parent, 'calls.log');
  writeFileSync(log, '');
  run('git', ['init', '--quiet'], target);
  const env = { ...withToolsOnPath(tools, withoutVariables('STUB_', process.env)), STUB_LOG: log };
  try {
    const result = invoke({ command, args, cwd: target, env });
    const tree = snapshotTree(target, ['.git']);
    return { tree, calls: readFileSync(log, 'utf8'), code: result.code, stderr: result.stderr };
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

const INSTALLED_FILES = [
  '.husky/commit-msg',
  '.husky/pre-commit',
  '.github/workflows/ci.yml',
  'vitest.timeout-scale.ts',
];

function initProblems(fromBinary: Installed, fromSource: Installed): string[] {
  const missing = INSTALLED_FILES.filter((path) => !fromBinary.tree.has(path)).map((path) => `${path} was not written`);
  const differ = treeDifferences(fromSource.tree, fromBinary.tree).map((line) => `binary and source differ: ${line}`);
  const exit = fromBinary.code === 0 ? [] : [`exit ${fromBinary.code}: ${fromBinary.stderr.trim()}`];
  const commands = fromBinary.calls === fromSource.calls ? [] : ['binary and source ran different commands'];
  const installs = fromBinary.calls.includes('npm install --save-dev') ? [] : ['no dependency install ran'];
  const held = [...fromBinary.tree.keys()].filter((path) => UNRELEASED.test(path)).map((path) => `delivered ${path}`);
  const hooks = fromBinary.calls.includes('npx husky') ? [] : ['husky was not run for the root of the repository'];
  return [...exit, ...missing, ...differ, ...commands, ...installs, ...held, ...hooks].map(
    (line) => `init --yes: ${line}`,
  );
}

function checkInit(binary: string): void {
  const tools = mkdtempSync(join(tmpdir(), 'binary-smoke-tools-'));
  try {
    for (const tool of STUBBED_TOOLS) writeStubTool(tools, tool);
    const entry = join(repository, 'packages/cli/src/main.ts');
    const fromBinary = installInto(binary, ['init', '--yes'], tools);
    const fromSource = installInto(process.execPath, [entry, 'init', '--yes'], tools);
    problems.push(...initProblems(fromBinary, fromSource));
  } finally {
    rmSync(tools, { recursive: true, force: true });
  }
}

function smoke(): void {
  const home = mkdtempSync(join(tmpdir(), 'binary-smoke-bin-'));
  const target = mkdtempSync(join(tmpdir(), 'binary-smoke-target-'));
  try {
    problems.push(...commandProblems(verifyCommands(process.platform, source)));
    const binary = join(home, platformShape.binaryName);
    copyFileSync(source, binary);
    checkSurface(binary, target);
    checkRunsGivenLines(binary, target);
    checkPacksList(binary, target);
    checkEval(binary, target);
    mkdirSync(join(target, '.git'));
    const packs = ['--pack', 'hmod', '--pack', 'evl'];
    expectExit('adr sync', run(binary, ['adr', 'sync', ...packs], target));
    checkSyncedFiles(target);
    expectExit('adr sync --check', run(binary, ['adr', 'sync', '--check', ...packs], target));
    checkUnreleasedRefused(binary, target);
    checkInit(binary);
    problems.push(...projectProblems(binary));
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
