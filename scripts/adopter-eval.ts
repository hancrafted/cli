import { spawnSync } from 'node:child_process';
import {
  accessSync,
  chmodSync,
  constants,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { EXPECTED_ROWS, SKILL, SUITE_FILES } from './adopter-eval-suite.ts';

const repository = process.cwd();
const source = resolve(process.argv[2] ?? 'dist/hancrafted');
const problems: string[] = [];
const GIT_IDENTITY = [
  '-c',
  'user.name=adopter',
  '-c',
  'user.email=adopter@localhost',
  '-c',
  'core.hooksPath=/dev/null',
];
const STUBBED_TOOLS = ['npm', 'npx', 'gh', 'node'];

interface Invocation {
  command: string;
  args: readonly string[];
  cwd: string;
  path?: string;
}

interface Result {
  code: number | null;
  stdout: string;
  stderr: string;
}

function environment(path: string): NodeJS.ProcessEnv {
  const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  return { ...Object.fromEntries(kept), PATH: path };
}

function invoke({ command, args, cwd, path = process.env.PATH ?? '' }: Invocation): Result {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env: environment(path), timeout: 120_000 });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

const note = (label: string, result: Result) =>
  `${label}: exit ${result.code}: ${result.stderr.trim() || result.stdout.trim()}`;

function expectExit(label: string, result: Result): void {
  if (result.code !== 0) problems.push(note(label, result));
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function pathWithoutPromptfoo(): string {
  return (process.env.PATH ?? '')
    .split(delimiter)
    .filter((folder) => folder !== '' && !isExecutable(join(folder, 'promptfoo')))
    .join(delimiter);
}

function stubTools(folder: string): void {
  mkdirSync(folder);
  for (const tool of STUBBED_TOOLS) {
    const path = join(folder, tool);
    writeFileSync(path, '#!/bin/sh\nexit 0\n');
    chmodSync(path, 0o755);
  }
}

const git = (project: string, args: readonly string[]): Result => invoke({ command: 'git', args, cwd: project });

function commit(project: string, message: string): void {
  expectExit(`git add (${message})`, git(project, ['add', '-A']));
  expectExit(`git commit (${message})`, git(project, [...GIT_IDENTITY, 'commit', '-q', '-m', message]));
}

function initProject(binary: string, project: string, tools: string): void {
  stubTools(tools);
  expectExit('git init', git(project, ['init', '-q']));
  const path = `${tools}${delimiter}${process.env.PATH ?? ''}`;
  expectExit('init --yes', invoke({ command: binary, args: ['init', '--yes'], cwd: project, path }));
}

function writeSuite(project: string): void {
  for (const [relative, text] of Object.entries(SUITE_FILES)) {
    const file = join(project, relative);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

interface Lock {
  name?: string;
  packages: Record<string, { version?: string; devDependencies?: Record<string, string> }>;
}

function promptfooLock(name: string): { version: string; lock: Lock } {
  const lock: Lock = JSON.parse(readFileSync(join(repository, 'package-lock.json'), 'utf8'));
  const version = lock.packages['node_modules/promptfoo']?.version;
  if (version === undefined) throw new Error('package-lock.json does not lock promptfoo');
  const isWorkspace = (path: string) => path.startsWith('packages/') || path.startsWith('node_modules/@hancrafted/');
  const kept = Object.entries(lock.packages).filter(([path]) => path !== '' && !isWorkspace(path));
  const root = { devDependencies: { promptfoo: version } };
  return { version, lock: { ...lock, name, packages: { '': root, ...Object.fromEntries(kept) } } };
}

function installPromptfoo(project: string): void {
  const manifestPath = join(project, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const { version, lock } = promptfooLock(manifest.name);
  const withPromptfoo = { ...manifest, devDependencies: { ...manifest.devDependencies, promptfoo: version } };
  writeFileSync(manifestPath, `${JSON.stringify(withPromptfoo, null, 2)}\n`);
  writeFileSync(join(project, 'package-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
  const args = ['ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'];
  const installed = invoke({ command: 'npm', args, cwd: project });
  if (installed.code !== 0)
    problems.push(
      `${note('npm ci --offline', installed)} (the check needs a warm npm cache: run npm ci in the repository first)`,
    );
}

const evalSkill = (binary: string, project: string, path: string) =>
  invoke({ command: binary, args: ['eval', SKILL], cwd: project, path });

interface Row {
  metadata?: { id?: string };
  success?: boolean;
  error?: string;
  response?: { output?: string };
}

interface Span {
  name: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
}

function resultsFolder(project: string, stdout: string): string {
  const relative = /results in (\S+)/.exec(stdout)?.[1];
  if (relative === undefined) throw new Error(`eval printed no results folder: ${stdout.slice(0, 300)}`);
  return join(project, relative);
}

const rowsOf = (folder: string): Row[] =>
  JSON.parse(readFileSync(join(folder, 'promptfoo.json'), 'utf8')).results.results;

function rowProblems(rows: readonly Row[]): string[] {
  const found = rows.map((row) => `${row.metadata?.id}=${row.success}:${row.response?.output}`).sort();
  const expected = Object.entries(EXPECTED_ROWS).map(([id, output]) => `${id}=true:${output}`);
  if (JSON.stringify(found) === JSON.stringify(expected)) return [];
  return [`rows ${found.join(' | ')}, expected ${expected.join(' | ')}`];
}

function spanProblems(folder: string): string[] {
  const { spans }: { spans: Span[] } = JSON.parse(readFileSync(join(folder, 'traces.json'), 'utf8'));
  const interactions = spans.filter((span) => span.name === 'fake_cli.interaction');
  const underRun = interactions.filter((span) =>
    spans.some((run) => run.name === 'fake' && run.traceId === span.traceId && run.spanId === span.parentSpanId),
  );
  const expected = Object.keys(EXPECTED_ROWS).length;
  if (interactions.length === expected && underRun.length === expected) return [];
  return [
    `${underRun.length} of ${interactions.length} fake_cli.interaction spans sit under a run span, expected ${expected}`,
  ];
}

function checkSuccess(binary: string, project: string, path: string): void {
  const ran = evalSkill(binary, project, path);
  if (ran.code !== 0) return void problems.push(note('eval', ran));
  const folder = resultsFolder(project, ran.stdout);
  const found = [...rowProblems(rowsOf(folder)), ...spanProblems(folder)];
  if (!readFileSync(join(folder, 'report.md'), 'utf8').includes('pass@1 yes'))
    found.push('report.md has no passing row');
  problems.push(...found.map((line) => `eval: ${line}`));
}

function checkPromptfooMissing(binary: string, project: string, path: string): void {
  const hidden = join(project, 'node_modules.hidden');
  renameSync(join(project, 'node_modules'), hidden);
  try {
    const ran = evalSkill(binary, project, path);
    if (ran.code !== 1 || !ran.stderr.includes('promptfoo is not installed'))
      problems.push(note('eval without promptfoo', ran));
  } finally {
    renameSync(hidden, join(project, 'node_modules'));
  }
}

function checkSkillMissing(binary: string, project: string, path: string): void {
  expectExit('git rm skill', git(project, ['rm', '-rq', `skills/${SKILL}`]));
  commit(project, 'drop the skill');
  const ran = evalSkill(binary, project, path);
  const errors = rowsOf(resultsFolder(project, ran.stdout)).map((row) => row.error ?? '');
  const names = (error: string) => error.includes(`cannot install ${SKILL}`) && error.includes(`skills/${SKILL}`);
  if (ran.code !== 1 || errors.length === 0 || !errors.every(names))
    problems.push(note('eval without the skill folder', ran));
}

function adopt(): void {
  const parent = mkdtempSync(join(tmpdir(), 'adopter-eval-'));
  try {
    const binary = join(parent, 'hancrafted');
    copyFileSync(source, binary);
    const project = join(parent, 'project');
    mkdirSync(project);
    initProject(binary, project, join(parent, 'tools'));
    writeSuite(project);
    installPromptfoo(project);
    commit(project, 'the project');
    const path = pathWithoutPromptfoo();
    checkSuccess(binary, project, path);
    checkPromptfooMissing(binary, project, path);
    checkSkillMissing(binary, project, path);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

adopt();
for (const problem of problems) console.error(`adopter eval: ${problem}`);
console.log(
  problems.length === 0
    ? `adopter eval: ${source} ran eval in a fresh project`
    : `adopter eval: ${problems.length} problem(s)`,
);
process.exitCode = problems.length === 0 ? 0 : 1;
