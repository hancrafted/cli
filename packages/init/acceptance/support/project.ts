import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll } from 'vitest';
import { parse } from 'yaml';
import {
  CONFIG_FILE,
  git,
  isolatedEnvironment,
  type Outcome,
  REPOSITORY,
  runHancrafted,
  temporaryFolder,
  type Variables,
  writeFiles,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

const SUPPORT = join(REPOSITORY, 'packages/init/acceptance/support');
const STAND_INS = ['npm', 'npx', 'gh', 'hancrafted'];
const REAL_TOOLS = ['git', 'sh', 'basename', 'date', 'dirname', 'mkdir', 'rm', 'sleep'];

function located(tool: string): string {
  const candidates = (process.env.PATH ?? '').split(delimiter).map((folder) => join(folder, tool));
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) throw new Error(`the tests need ${tool} on PATH`);
  return found;
}

export const MANIFEST_FILE = '.hancrafted/manifest.json';

export interface Project {
  readonly folder: string;
  readonly variables: Variables;
}

export function emptyFolder(): Project {
  const bin = temporaryFolder();
  for (const tool of STAND_INS) symlinkSync(join(SUPPORT, 'stand-in.sh'), join(bin, tool));
  for (const tool of REAL_TOOLS) symlinkSync(located(tool), join(bin, tool));
  symlinkSync(process.execPath, join(bin, 'node'));
  const log = join(bin, 'calls.log');
  writeFileSync(log, '');
  return {
    folder: temporaryFolder(),
    variables: {
      PATH: bin,
      STAND_IN_LOG: log,
      STAND_IN_NPM_INSTALL: join(SUPPORT, 'npm-install.ts'),
    },
  };
}

export function commitAll({ folder }: Project): void {
  git(folder, 'add', '--all');
  git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'state');
}

export function repository(files: Readonly<Record<string, string>> = {}): Project {
  const project = emptyFolder();
  git(project.folder, 'init', '--quiet', '-b', 'main');
  writeFiles(project.folder, files);
  if (Object.keys(files).length > 0) commitAll(project);
  return project;
}

export function run({ folder, variables }: Project, args: readonly string[], extra: Variables = {}): Outcome {
  return runHancrafted(args, { cwd: folder, env: { ...variables, ...extra }, input: '' });
}

const templates = new Map<string, string>();

afterAll(() => {
  for (const folder of templates.values()) rmSync(folder, { recursive: true, force: true });
});

function newTemplate(integrations: string, files: Readonly<Record<string, string>>): string {
  const project = repository(files);
  const { status, stderr } = run(project, ['init', `--integrations=${integrations}`]);
  if (status !== 0) throw new Error(`init exited ${status}: ${stderr}`);
  commitAll(project);
  const template = mkdtempSync(join(tmpdir(), 'hancrafted-template-'));
  cpSync(project.folder, template, { recursive: true, verbatimSymlinks: true });
  return template;
}

export function setUpProject(integrations: string, files: Readonly<Record<string, string>> = {}): Project {
  const key = JSON.stringify([integrations, files]);
  const template = templates.get(key) ?? newTemplate(integrations, files);
  templates.set(key, template);
  const project = emptyFolder();
  cpSync(template, project.folder, { recursive: true, verbatimSymlinks: true });
  return project;
}

export function commitFiles(project: Project, files: Readonly<Record<string, string>>): void {
  writeFiles(project.folder, files);
  commitAll(project);
}

export function commitConfig(project: Project, values: Readonly<Record<string, unknown>>): void {
  const config = parse(read(project, CONFIG_FILE)) as Record<string, unknown>;
  commitFiles(project, { [CONFIG_FILE]: `${JSON.stringify({ ...config, ...values }, null, 2)}\n` });
}

export const toolCalls = ({ variables }: Project): string[] =>
  readFileSync(variables.STAND_IN_LOG ?? '', 'utf8')
    .split('\n')
    .filter(Boolean);

export const read = ({ folder }: Project, path: string): string => readFileSync(join(folder, path), 'utf8');

export const has = ({ folder }: Project, path: string): boolean => existsSync(join(folder, path));

export function filesIn(folder: string): Record<string, string> {
  const entries = readdirSync(folder, { recursive: true, withFileTypes: true });
  return Object.fromEntries(
    entries
      .filter((entry) => !entry.isDirectory())
      .map((entry) => [entry, join(entry.parentPath, entry.name)] as const)
      .filter(([, path]) => !path.startsWith(join(folder, '.git/')))
      .map(([entry, path]) => [
        path.slice(folder.length + 1),
        entry.isSymbolicLink() ? `link to ${readlinkSync(path)}` : readFileSync(path, 'latin1'),
      ]),
  );
}

export const jsonOf = (project: Project, path: string): Record<string, unknown> =>
  JSON.parse(read(project, path)) as Record<string, unknown>;

export const scriptsOf = (project: Project): Record<string, string> =>
  jsonOf(project, 'package.json').scripts as Record<string, string>;

export const pushBranches = (workflow: string): unknown =>
  (parse(workflow) as { on: { push: { branches: unknown } } }).on.push.branches;

export function runHook({ folder, variables }: Project, hook: string, extra: Variables = {}): number | null {
  const env = isolatedEnvironment({ ...variables, ...extra });
  return spawnSync('sh', [`.husky/${hook}`], { cwd: folder, env, input: '' }).status;
}
