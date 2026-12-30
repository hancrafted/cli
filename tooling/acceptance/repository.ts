import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import {
  constants,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, delimiter, dirname, join } from 'node:path';
import {
  git,
  type Invocation,
  isolatedEnvironment,
  type Outcome,
  REPOSITORY,
  temporaryFolder,
  type Variables,
  writeFiles,
} from './hancrafted.ts';

const HANG_LIMIT = { timeout: 110_000, killSignal: 'SIGKILL' } as const;
const PACKAGE_SCOPE = '@hancrafted';
const TOOLS = ['package.json', 'scripts', 'tooling', '.claude/settings.json', '.github/hooks'];

function copyEntry(path: string, folder: string): void {
  const source = join(REPOSITORY, path);
  const entry = lstatSync(source, { throwIfNoEntry: false });
  if (entry === undefined) return;
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  if (entry.isSymbolicLink()) symlinkSync(readlinkSync(source), join(folder, path));
  else copyFileSync(source, join(folder, path), constants.COPYFILE_FICLONE);
}

function linkDependencies(folder: string): void {
  const dependencies = join(REPOSITORY, 'node_modules');
  mkdirSync(join(folder, 'node_modules'));
  for (const name of readdirSync(dependencies).filter((entry) => entry !== PACKAGE_SCOPE))
    symlinkSync(join(dependencies, name), join(folder, 'node_modules', name));
  for (const name of readdirSync(join(dependencies, PACKAGE_SCOPE)))
    copyEntry(join('node_modules', PACKAGE_SCOPE, name), folder);
}

export function copyRepository(folder: string): void {
  const listed = git(REPOSITORY, 'ls-files', '-z', '--cached', '--others', '--exclude-standard');
  for (const path of new Set(listed.split('\0').filter(Boolean))) copyEntry(path, folder);
  linkDependencies(folder);
}

export function repositoryCopy(): string {
  const folder = temporaryFolder();
  copyRepository(folder);
  return folder;
}

export function smallProject(files: Readonly<Record<string, string>>): string {
  const folder = temporaryFolder();
  for (const path of TOOLS.filter((tool) => existsSync(join(REPOSITORY, tool))))
    cpSync(join(REPOSITORY, path), join(folder, path), {
      recursive: true,
      filter: (source) => basename(source) !== 'acceptance',
    });
  symlinkSync(join(REPOSITORY, 'node_modules'), join(folder, 'node_modules'));
  writeFiles(folder, files);
  return folder;
}

function outcomeOf(result: SpawnSyncReturns<string>): Outcome {
  if (result.error !== undefined) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const environmentOf = (extra: Variables = {}): Record<string, string | undefined> =>
  isolatedEnvironment({
    PATH: [dirname(process.execPath), process.env.PATH ?? ''].join(delimiter),
    npm_config_offline: 'true',
    npm_config_update_notifier: 'false',
    ...extra,
  });

export interface ScriptInvocation extends Invocation {
  readonly args?: readonly string[];
}

export const runScript = (name: string, { cwd, env, args = [] }: ScriptInvocation): Outcome =>
  outcomeOf(
    spawnSync('npm', ['run', '-s', name, '--', ...args], {
      cwd,
      env: environmentOf(env),
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      ...HANG_LIMIT,
    }),
  );

export const runShell = (command: string, { cwd, env, input = '' }: Invocation): Outcome =>
  outcomeOf(spawnSync('sh', ['-c', command], { cwd, env: environmentOf(env), encoding: 'utf8', input, ...HANG_LIMIT }));

export const readText = (folder: string, path: string): string => readFileSync(join(folder, path), 'utf8');

export function editText(folder: string, path: string, edit: (text: string) => string): void {
  const before = readText(folder, path);
  const after = edit(before);
  if (after === before) throw new Error(`the edit changed nothing in ${path}`);
  writeFileSync(join(folder, path), after);
}
