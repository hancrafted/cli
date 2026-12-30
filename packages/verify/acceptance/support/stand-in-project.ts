import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import {
  commandLine,
  CONFIG_FILE,
  git,
  isolatedEnvironment,
  type Outcome,
  runHancrafted,
  temporaryFolder,
  writeFiles,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';
import { SCRIPTS, standInTools } from './stand-in-tools.ts';

const NO_OBJECT = '0'.repeat(40);

const CONFIG_KEYS = {
  baseBranch: 'baseBranch',
  buildGlobs: 'buildGlobs',
  buildScript: 'buildScript',
  docsGlobs: 'docsGlobs',
  extraChecks: 'extraVerifySteps',
  hooks: 'hooks',
  mutationMinimumScore: 'mutationMinScore',
  mutationTimeBudgetSeconds: 'mutationTimeBudgetSeconds',
  testBudgetMilliseconds: 'testBudgetMilliseconds',
};

export type Settings = Readonly<Partial<Record<keyof typeof CONFIG_KEYS, unknown>>>;

const DEFAULT_SETTINGS: Settings = {
  baseBranch: 'main',
  buildGlobs: ['src/**'],
  buildScript: 'build',
  docsGlobs: ['docs/**/*.md'],
};

const PATH_WITHOUT_INSTALLED_TOOLS = (process.env.PATH ?? '')
  .split(delimiter)
  .filter((folder) => !folder.includes('node_modules'))
  .join(delimiter);

const VARIABLES = { PATH: PATH_WITHOUT_INSTALLED_TOOLS };

const LOCKFILE = '{"lockfileVersion":3,"packages":{}}\n';

export interface Project {
  readonly folder: string;
  readonly log: string;
  readonly remote: string;
}

export function installTool(project: Project, name: string, script: string): void {
  const file = join(project.folder, 'node_modules/.bin', name);
  writeFiles(project.folder, { [`node_modules/.bin/${name}`]: script });
  chmodSync(file, 0o755);
}

export function configure(project: Project, settings: Settings = {}): void {
  const named = Object.entries({ ...DEFAULT_SETTINGS, ...settings });
  const config = Object.fromEntries(named.map(([name, value]) => [CONFIG_KEYS[name as keyof Settings], value]));
  writeFiles(project.folder, { [CONFIG_FILE]: `${JSON.stringify(config)}\n` });
}

export function commitAll(project: Project, message: string): string {
  git(project.folder, 'add', '--all');
  git(project.folder, 'commit', '--quiet', '--no-verify', '-m', message);
  return git(project.folder, 'rev-parse', 'HEAD');
}

export function uncommittedProject(settings: Settings = {}): Project {
  const folder = temporaryFolder();
  const outside = temporaryFolder();
  const project = { folder, log: join(outside, 'ran.log'), remote: join(outside, 'remote.git') };
  writeFiles(folder, {
    '.archgate/adrs/README.md': 'Decisions\n',
    '.gitignore': 'node_modules/\n',
    'docs/guide.md': 'Guide\n',
    'node_modules/.package-lock.json': LOCKFILE,
    'package-lock.json': LOCKFILE,
    'package.json': `${JSON.stringify({ name: 'project', scripts: SCRIPTS, 'lint-staged': { '*': 'true' } })}\n`,
    'src/sum.ts': 'export const sum = (a: number, b: number): number => a + b;\n',
    'vitest.build.config.ts': 'export default {};\n',
    'vitest.slow.config.ts': 'export default {};\n',
  });
  configure(project, settings);
  for (const [name, text] of Object.entries(standInTools(project.log))) installTool(project, name, text);
  git(folder, 'init', '--quiet', '--initial-branch=main');
  return project;
}

export function projectOnBranch(settings: Settings = {}): Project {
  const project = uncommittedProject(settings);
  commitAll(project, 'first');
  git(project.folder, 'checkout', '--quiet', '-b', 'topic');
  return project;
}

export const verify = (project: Project, ...args: readonly string[]): Outcome =>
  runHancrafted(['verify', ...args], { cwd: project.folder, env: VARIABLES });

export const checksRun = (project: Project): string[] =>
  existsSync(project.log) ? readFileSync(project.log, 'utf8').trim().split('\n') : [];

export function forgetChecks(project: Project): void {
  writeFileSync(project.log, '');
}

export const pushLine = (commit: string, branch: string): string =>
  `refs/heads/${branch} ${commit} refs/heads/${branch} ${NO_OBJECT}\n`;

export const pushHook = (project: Project, input: string): Outcome =>
  runHancrafted(['verify', 'push', '--from-hook'], { cwd: project.folder, env: VARIABLES, input });

export function installHook(project: Project, hook: 'pre-commit' | 'pre-push'): void {
  const [node, line] = commandLine('verify', hook === 'pre-commit' ? 'commit' : 'push', '--from-hook');
  const file = join(project.folder, '.git/hooks', hook);
  const command = [node, ...line].map((word) => `'${word}'`).join(' ');
  writeFiles(project.folder, { [`.git/hooks/${hook}`]: `#!/bin/sh\nexec ${command}\n` });
  chmodSync(file, 0o755);
}

export function addRemote(project: Project): void {
  git(project.folder, 'init', '--quiet', '--bare', project.remote);
  git(project.folder, 'remote', 'add', 'origin', project.remote);
}

export function tryGit(project: Project, ...args: readonly string[]): Outcome {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com'];
  const result = spawnSync('git', [...identity, ...args], {
    cwd: project.folder,
    env: isolatedEnvironment(VARIABLES),
    encoding: 'utf8',
    timeout: 110_000,
    killSignal: 'SIGKILL',
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
