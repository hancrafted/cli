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
import {
  excerpt,
  INSTALL_ATTEMPTS,
  linkNode,
  scrubbedPath,
  STALE_PREFIX,
  sweepStale,
} from './adopter-eval-environment.ts';
import { invoke, note, type Result, stopRunning } from './adopter-eval-process.ts';
import { promptfooLock } from './adopter-eval-lock.ts';
import { resultsFolder, rowProblems, rowsOf, spanProblems } from './adopter-eval-results.ts';
import { SKILL, SUITE_FILES } from './adopter-eval-suite.ts';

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
const STALE_AFTER_MILLISECONDS = 30 * 60_000;
const EXIT_ON_SIGNAL = { SIGINT: 130, SIGTERM: 143 } as const;
const COLD_CACHE_HINT = 'the check needs a warm npm cache or the network: run npm ci in the repository first';
let parentFolder: string | undefined;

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

function pathWithoutPromptfoo(nodeFolder: string): string {
  linkNode(nodeFolder);
  return scrubbedPath(process.env.PATH ?? '', nodeFolder, (folder) => isExecutable(join(folder, 'promptfoo')));
}

function stubTools(folder: string): void {
  mkdirSync(folder);
  for (const tool of STUBBED_TOOLS) {
    const path = join(folder, tool);
    writeFileSync(path, '#!/bin/sh\nexit 0\n');
    chmodSync(path, 0o755);
  }
}

const git = (project: string, args: readonly string[]): Promise<Result> =>
  invoke({ command: 'git', args, cwd: project });

async function commit(project: string, message: string): Promise<void> {
  expectExit(`git add (${message})`, await git(project, ['add', '-A']));
  expectExit(`git commit (${message})`, await git(project, [...GIT_IDENTITY, 'commit', '-q', '-m', message]));
}

async function initProject(binary: string, project: string, tools: string): Promise<void> {
  stubTools(tools);
  expectExit('git init', await git(project, ['init', '-q']));
  const path = `${tools}${delimiter}${process.env.PATH ?? ''}`;
  expectExit('init --yes', await invoke({ command: binary, args: ['init', '--yes'], cwd: project, path }));
}

function writeSuite(project: string): void {
  for (const [relative, text] of Object.entries(SUITE_FILES)) {
    const file = join(project, relative);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

async function installPromptfoo(project: string): Promise<void> {
  const manifestPath = join(project, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const { version, lock } = promptfooLock(repository, manifest.name);
  const withPromptfoo = { ...manifest, devDependencies: { ...manifest.devDependencies, promptfoo: version } };
  writeFileSync(manifestPath, `${JSON.stringify(withPromptfoo, null, 2)}\n`);
  writeFileSync(join(project, 'package-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
  const failures: string[] = [];
  for (const { flag, says } of INSTALL_ATTEMPTS) {
    const args = ['ci', flag, '--ignore-scripts', '--no-audit', '--no-fund'];
    const installed = await invoke({ command: 'npm', args, cwd: project });
    if (installed.code === 0) {
      console.log(`adopter eval: promptfoo installed with npm ci ${flag} (${says})`);
      return;
    }
    failures.push(note(`npm ci ${flag}`, installed));
  }
  problems.push(`${failures.join('\n')}\n(${COLD_CACHE_HINT})`);
}

const evalSkill = (binary: string, project: string, path: string) =>
  invoke({ command: binary, args: ['eval', SKILL], cwd: project, path });

async function checkSuccess(binary: string, project: string, path: string): Promise<void> {
  const ran = await evalSkill(binary, project, path);
  if (ran.code !== 0) return void problems.push(note('eval', ran));
  const folder = resultsFolder(project, ran.stdout);
  const found = [...rowProblems(rowsOf(folder)), ...spanProblems(folder)];
  if (!readFileSync(join(folder, 'report.md'), 'utf8').includes('pass@1 yes'))
    found.push('report.md has no passing row');
  problems.push(...found.map((line) => `eval: ${line}`));
  if (found.length > 0 && ran.stderr.trim() !== '') problems.push(`eval stderr: ${excerpt(ran.stderr)}`);
}

async function checkPromptfooMissing(binary: string, project: string, path: string): Promise<void> {
  const hidden = join(project, 'node_modules.hidden');
  renameSync(join(project, 'node_modules'), hidden);
  try {
    const ran = await evalSkill(binary, project, path);
    if (ran.code !== 1 || !ran.stderr.includes('promptfoo is not installed'))
      problems.push(note('eval without promptfoo', ran));
  } finally {
    renameSync(hidden, join(project, 'node_modules'));
  }
}

async function checkSkillMissing(binary: string, project: string, path: string): Promise<void> {
  expectExit('git rm skill', await git(project, ['rm', '-rq', `skills/${SKILL}`]));
  await commit(project, 'drop the skill');
  const ran = await evalSkill(binary, project, path);
  const errors = rowsOf(resultsFolder(project, ran.stdout)).map((row) => row.error ?? '');
  const names = (error: string) => error.includes(`cannot install ${SKILL}`) && error.includes(`skills/${SKILL}`);
  if (ran.code !== 1 || errors.length === 0 || !errors.every(names))
    problems.push(note('eval without the skill folder', ran));
}

async function attempt(label: string, step: () => void | Promise<void>): Promise<boolean> {
  const before = problems.length;
  try {
    await step();
  } catch (error) {
    problems.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
  return problems.length === before;
}

async function adopt(parent: string): Promise<void> {
  const binary = join(parent, 'hancrafted');
  copyFileSync(source, binary);
  const project = join(parent, 'project');
  mkdirSync(project);
  const setup = [
    ['init', () => initProject(binary, project, join(parent, 'tools'))],
    ['write suite', () => writeSuite(project)],
    ['install promptfoo', () => installPromptfoo(project)],
    ['commit', () => commit(project, 'the project')],
  ] as const;
  for (const [label, step] of setup) if (!(await attempt(label, step))) return;
  const path = pathWithoutPromptfoo(join(parent, 'node-only'));
  await attempt('eval success', () => checkSuccess(binary, project, path));
  await attempt('eval without promptfoo', () => checkPromptfooMissing(binary, project, path));
  await attempt('eval without the skill', () => checkSkillMissing(binary, project, path));
}

function removeParent(): void {
  if (parentFolder !== undefined) rmSync(parentFolder, { recursive: true, force: true, maxRetries: 3 });
}

async function interrupted(signal: keyof typeof EXIT_ON_SIGNAL): Promise<never> {
  await stopRunning();
  removeParent();
  console.error(`adopter eval: interrupted by ${signal}; removed its temporary folder`);
  return process.exit(EXIT_ON_SIGNAL[signal]);
}

for (const signal of Object.keys(EXIT_ON_SIGNAL) as (keyof typeof EXIT_ON_SIGNAL)[])
  process.once(signal, () => void interrupted(signal));

for (const folder of sweepStale(tmpdir(), Date.now(), STALE_AFTER_MILLISECONDS))
  console.log(`adopter eval: removed stale ${folder}`);
const parent = mkdtempSync(join(tmpdir(), STALE_PREFIX));
parentFolder = parent;
try {
  await attempt('adopter eval', () => adopt(parent));
} finally {
  removeParent();
}
for (const problem of problems) console.error(`adopter eval: ${problem}`);
console.log(
  problems.length === 0
    ? `adopter eval: ${source} ran eval in a fresh project`
    : `adopter eval: ${problems.length} problem(s)`,
);
process.exitCode = problems.length === 0 ? 0 : 1;
