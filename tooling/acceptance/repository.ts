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
import { git, REPOSITORY, type Variables, writeFiles } from './hancrafted.ts';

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

export function addTools(project: string): Variables {
  for (const path of TOOLS.filter((tool) => existsSync(join(REPOSITORY, tool))))
    cpSync(join(REPOSITORY, path), join(project, path), {
      recursive: true,
      force: false,
      filter: (source) => basename(source) !== 'acceptance',
    });
  if (!existsSync(join(project, 'node_modules'))) linkDependencies(project);
  return {
    CLAUDE_PROJECT_DIR: project,
    PATH: [dirname(process.execPath), '/usr/bin', '/bin'].join(delimiter),
    npm_config_offline: 'true',
    npm_config_update_notifier: 'false',
  };
}

export const withTools =
  (change: (project: string) => void) =>
  (project: string): Variables => {
    const env = addTools(project);
    change(project);
    return env;
  };

interface HookGroup {
  readonly matcher?: string;
  readonly command?: string;
  readonly hooks?: readonly { readonly command: string }[];
}

const commandsOf = ({ command, hooks = [] }: HookGroup): string[] =>
  command === undefined ? hooks.map((hook) => hook.command) : [command];

export const withHooksOf = (settings: string, event: string, agentType = ''): ((project: string) => Variables) =>
  withTools((project) => {
    const { hooks } = JSON.parse(readText(project, settings)) as { hooks: Record<string, HookGroup[]> };
    const started = hooks[event].filter(({ matcher = '.*' }) => new RegExp(`^(?:${matcher})$`).test(agentType));
    writeFiles(project, {
      'hooks.sh': started
        .flatMap(commandsOf)
        .map((command) => `(${command})\n`)
        .join(''),
    });
  });

export const readText = (folder: string, path: string): string => readFileSync(join(folder, path), 'utf8');

export function editText(folder: string, path: string, edit: (text: string) => string): void {
  const before = readText(folder, path);
  const after = edit(before);
  if (after === before) throw new Error(`the edit changed nothing in ${path}`);
  writeFileSync(join(folder, path), after);
}
