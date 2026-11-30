import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import {
  addGitignoreLine,
  CONFIG_PATH,
  diffFolder,
  expandEntries,
  parseConfig,
  planCopies,
  proposeCandidates,
  README_PATH,
  readmeWriter,
  renderConfig,
  renderReadme,
  starterList,
  type Config,
  type FolderDiff,
} from './plan.pure.ts';

const STAMP = '.synced';
const LOOKBACK_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;
const EDITING_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

const git = (args: string[], cwd?: string): string =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

const mainRoot = path.dirname(git(['rev-parse', '--path-format=absolute', '--git-common-dir']).trim());
const contextRoot = path.join(mainRoot, 'docs', 'claude-project-context');
const here = git(['rev-parse', '--show-toplevel']).trim();
const branch = git(['branch', '--show-current']).trim();
const branchFolderSlug = (name: string) => name.replaceAll('/', '-');

interface Target {
  ref: string;
  folder: string;
  sessionEditCheckouts: string[];
}

const worktreeRootsLongestFirst: string[] = git(['worktree', 'list', '--porcelain'])
  .split('\n')
  .filter((line) => line.startsWith('worktree '))
  .map((line) => line.slice('worktree '.length))
  .sort((a, b) => b.length - a.length);

const skillVersion = (): string => {
  const skill = readFileSync(path.join(import.meta.dirname, '..', 'SKILL.md'), 'utf8');
  const version = /^\s+version: '([^']+)'/m.exec(skill)?.[1];
  if (version === undefined) throw new Error('SKILL.md declares no metadata.version');
  return version;
};

function configAt(ref: string): Config | null {
  let text: string;
  try {
    text = git(['show', `${ref}:${CONFIG_PATH}`]);
  } catch {
    return null;
  }
  return parseConfig(text);
}

function readFolder(folder: string): Map<string, string> {
  const current = new Map<string, string>();
  if (!existsSync(folder)) return current;
  for (const name of readdirSync(folder)) {
    if (!name.startsWith('.')) current.set(name, readFileSync(path.join(folder, name), 'utf8'));
  }
  return current;
}

function lastSync(folder: string): Date {
  const stamp = path.join(folder, STAMP);
  const stamped = existsSync(stamp) ? new Date(readFileSync(stamp, 'utf8').trim()) : null;
  return stamped !== null && !Number.isNaN(stamped.getTime()) ? stamped : new Date(Date.now() - LOOKBACK_MILLISECONDS);
}

function editedIn(line: string): string[] {
  let entry: { message?: { content?: unknown } };
  try {
    entry = JSON.parse(line);
  } catch {
    return [];
  }
  const content = entry.message?.content;
  if (!Array.isArray(content)) return [];
  return content
    .filter((part) => part?.type === 'tool_use' && EDITING_TOOLS.has(part.name))
    .map((part) => part.input?.file_path ?? part.input?.notebook_path)
    .filter((file): file is string => typeof file === 'string');
}

function sessionPaths(sessionEditCheckouts: string[], since: Date): string[] {
  const projects = path.join(homedir(), '.claude', 'projects');
  if (!existsSync(projects)) return [];
  const logDirectoryPrefixOfEveryCheckout = mainRoot.replaceAll(/[/.]/g, '-');
  const logs = readdirSync(projects)
    .filter((dir) => dir.startsWith(logDirectoryPrefixOfEveryCheckout))
    .flatMap((dir) => readdirSync(path.join(projects, dir)).map((name) => path.join(projects, dir, name)))
    .filter((log) => log.endsWith('.jsonl') && statSync(log).mtime >= since);
  const owner = (file: string) => worktreeRootsLongestFirst.find((root) => file.startsWith(root + '/'));
  return logs
    .flatMap((log) => readFileSync(log, 'utf8').split('\n').flatMap(editedIn))
    .filter((file) => sessionEditCheckouts.includes(owner(file) ?? ''))
    .map((file) => path.relative(owner(file) ?? '', file));
}

function commitPaths(range: string, since: Date): string[] {
  return git(['log', `--since=${since.toISOString()}`, '--name-only', '--format=', range])
    .split('\n')
    .filter((line) => line !== '');
}

const filesAt = (ref: string): string[] => git(['ls-tree', '-r', '--name-only', ref]).split('\n').filter(Boolean);

function proposeStarter(): string[] {
  const since = new Date(Date.now() - LOOKBACK_MILLISECONDS);
  const touched = [...sessionPaths(worktreeRootsLongestFirst, since), ...commitPaths('HEAD', since)];
  return starterList(filesAt('HEAD'), touched);
}

function printStarter(): void {
  const starter = proposeStarter();
  console.log(`proposed starter list for ${CONFIG_PATH} (${starter.length} files):`);
  for (const file of starter) console.log(`  - ${file}`);
}

function writeSetup(files: string[]): void {
  const configFile = path.join(here, CONFIG_PATH);
  if (existsSync(configFile)) throw new Error(`${CONFIG_PATH} already exists; edit it by hand`);
  mkdirSync(path.dirname(configFile), { recursive: true });
  writeFileSync(configFile, renderConfig(files));
  const ignoreFile = path.join(here, '.gitignore');
  const existing = existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : '';
  writeFileSync(ignoreFile, addGitignoreLine(existing));
  writeReadme();
  console.log(`✔ wrote ${CONFIG_PATH} (${files.length} files), ${README_PATH} and the .gitignore line`);
  console.log(`commit ${CONFIG_PATH}, ${README_PATH} and .gitignore, then run the sync again`);
}

function writeReadme(): void {
  writeFileSync(path.join(here, README_PATH), renderReadme(skillVersion(), new Date().toISOString().slice(0, 10)));
}

function migrate(): void {
  if (!existsSync(path.join(here, README_PATH))) throw new Error(`${README_PATH} is missing; run --setup --write`);
  writeReadme();
  console.log(`✔ rewrote ${README_PATH} for claude-project-context@${skillVersion()}; commit it`);
}

function warnIfReadmeStale(): void {
  const file = path.join(here, README_PATH);
  const writer = existsSync(file) ? readmeWriter(readFileSync(file, 'utf8')) : null;
  if (writer !== skillVersion())
    console.log(`! ${README_PATH} was written by ${writer ?? 'no version'}, not ${skillVersion()}; run --migrate`);
}

function printReport(diff: FolderDiff, proposals: string[]): void {
  const show = (label: string, names: string[]) => names.length > 0 && console.log(`  ${label}: ${names.join(', ')}`);
  if (diff.changed.length + diff.added.length + diff.removed.length === 0) console.log('  up to date');
  show('changed', diff.changed);
  show('added', diff.added);
  show('removed', diff.removed);
  show(`not in ${CONFIG_PATH}, propose adding`, proposals);
}

function sync(target: Target, apply: boolean): boolean {
  const relative = path.relative(mainRoot, target.folder);
  console.log(`${relative}/ (${target.ref})`);
  const config = configAt(target.ref);
  if (config === null) {
    console.log(`  ! no committed ${CONFIG_PATH} at ${target.ref}; skipped`);
    return false;
  }
  const atRef = filesAt(target.ref);
  const listed = expandEntries(config.files, atRef);
  const planned = new Map(planCopies(listed).map((copy) => [copy.name, git(['show', `${target.ref}:${copy.source}`])]));
  const diff = diffFolder(planned, readFolder(target.folder));
  const since = lastSync(target.folder);
  const range = target.ref === 'main' ? 'main' : `main..${target.ref}`;
  const touched = [...sessionPaths(target.sessionEditCheckouts, since), ...commitPaths(range, since)];
  const proposals = proposeCandidates({ touched, listed, atRef, candidates: config.candidates });

  printReport(diff, proposals);

  if (!apply) return false;
  rmSync(target.folder, { recursive: true, force: true });
  mkdirSync(target.folder, { recursive: true });
  for (const [name, content] of planned) writeFileSync(path.join(target.folder, name), content);
  writeFileSync(path.join(target.folder, STAMP), `${new Date().toISOString()}\n`);
  console.log(`  ✔ ${planned.size} files written`);
  return true;
}

function reportOrphans(): void {
  if (!existsSync(contextRoot)) return;
  const branchFolderSlugs = new Set(
    git(['branch', '--format=%(refname:short)']).split('\n').filter(Boolean).map(branchFolderSlug),
  );
  for (const entry of readdirSync(contextRoot, { withFileTypes: true }))
    if (entry.isDirectory() && !branchFolderSlugs.has(entry.name))
      console.log(`! orphaned: docs/claude-project-context/${entry.name}/ has no branch; delete it by hand`);
}

function runSync(apply: boolean): void {
  if (configAt('HEAD') === null) {
    printStarter();
    console.log(
      `✖ no committed ${CONFIG_PATH}: confirm the list, write it with --setup --write <file>..., commit it, then rerun`,
    );
    process.exit(1);
  }
  const targets: Target[] = [
    { ref: 'main', folder: path.join(contextRoot, 'main'), sessionEditCheckouts: worktreeRootsLongestFirst },
  ];
  if (branch === '') console.log('! detached HEAD: syncing main/ only');
  else if (branch !== 'main')
    targets.push({
      ref: branch,
      folder: path.join(contextRoot, branchFolderSlug(branch)),
      sessionEditCheckouts: [here],
    });
  const written = targets.filter((target) => sync(target, apply));
  reportOrphans();
  warnIfReadmeStale();
  if (!apply) {
    console.log('dry run: rerun with --apply to write the folders');
    return;
  }
  for (const target of written) console.log(`upload folder: ${target.folder}`);
}

const args = process.argv.slice(2);
try {
  if (args.includes('--migrate')) migrate();
  else if (args.includes('--setup')) {
    const writeAt = args.indexOf('--write');
    if (writeAt === -1) printStarter();
    else writeSetup(args.slice(writeAt + 1));
  } else runSync(args.includes('--apply'));
} catch (error) {
  console.error(`✖ ${(error as Error).message}`);
  process.exit(1);
}
