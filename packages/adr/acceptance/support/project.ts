import { chmodSync, existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  CONFIG_FILE,
  git,
  type Outcome,
  runHancrafted,
  temporaryFolder,
  type Variables,
  writeFiles,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

export type Tree = Readonly<Record<string, string>>;

const ADRS_FOLDER = '.archgate/adrs';
const RULES_FOLDER = '.claude/rules';
export const ARCHGATE_CONFIG = '.archgate/config.json';

export function project(files: Tree = {}): string {
  const folder = temporaryFolder();
  git(folder, 'init', '--quiet', '--initial-branch=main');
  writeFiles(folder, files);
  return folder;
}

export const adr = (cwd: string, args: readonly string[], env?: Variables): Outcome =>
  runHancrafted(['adr', ...args], env === undefined ? { cwd } : { cwd, env });

export function syncedProject(files: Tree = {}): string {
  const folder = project(files);
  const outcome = adr(folder, ['sync']);
  if (outcome.status !== 0) throw new Error(`adr sync exited ${outcome.status}: ${outcome.stderr}`);
  return folder;
}

export const CHOICE_KEY = 'adrPacks';

export const configOf = (settings: Readonly<Record<string, unknown>>): Tree => ({
  [CONFIG_FILE]: `${JSON.stringify(settings, null, 2)}\n`,
});

export const choiceOf = (...packs: readonly string[]): Tree => configOf({ [CHOICE_KEY]: packs });

export function treeOf(folder: string, below = ''): Record<string, string> {
  const entries = readdirSync(join(folder, below)).filter((name) => name !== '.git');
  return Object.fromEntries(
    entries.flatMap((name) => {
      const path = below === '' ? name : `${below}/${name}`;
      const status = lstatSync(join(folder, path));
      if (status.isDirectory()) return [[`${path}/`, 'folder'], ...Object.entries(treeOf(folder, path))];
      const content = status.isSymbolicLink() ? readlinkSync(join(folder, path)) : read(folder, path);
      return [[path, content]];
    }),
  );
}

export function missingImports(folder: string, path: string): string[] {
  const targets = Array.from(read(folder, path).matchAll(/ from '(\.[^']+)'/g), ([, target]) => target);
  return targets.filter(
    (target) => !['', '.ts'].some((extension) => existsSync(join(folder, dirname(path), `${target}${extension}`))),
  );
}

export const read = (folder: string, path: string): string => readFileSync(join(folder, path), 'utf8');

const namesIn = (folder: string, below: string): string[] => Object.keys(treeOf(folder, below));

export const adrFiles = (folder: string, prefix: string): string[] =>
  namesIn(folder, ADRS_FOLDER).filter((path) => path.startsWith(`${ADRS_FOLDER}/${prefix}-`));

export function adrDocument(folder: string, id: string): string {
  const path = adrFiles(folder, id).find((file) => file.endsWith('.md'));
  if (path === undefined) throw new Error(`${folder} holds no document of ${id}`);
  return path;
}

export function linkTo(folder: string, document: string): string | undefined {
  const target = realpathSync(join(folder, document));
  return namesIn(folder, RULES_FOLDER).find((path) => {
    const link = join(folder, path);
    return lstatSync(link).isSymbolicLink() && realpathSync(link) === target;
  });
}

export const ruleLinks = (folder: string, prefix: string): string[] =>
  namesIn(folder, RULES_FOLDER).filter((path) =>
    path.toLowerCase().startsWith(`${RULES_FOLDER}/${prefix.toLowerCase()}-`),
  );

export const domainsOf = (folder: string): unknown => JSON.parse(read(folder, ARCHGATE_CONFIG)).domains;

export function installTool(folder: string, path: string, script: string): void {
  writeFiles(folder, { [path]: script });
  chmodSync(join(folder, path), 0o755);
}
