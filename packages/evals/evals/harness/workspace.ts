import type { AbsolutePath, EntryKind, Fs, Ports } from '@hancrafted/kernel';

import { relativeTo, under } from './absolute.pure.ts';
import { copyTree } from './copy-tree.ts';
import { gitEnvironment } from './git-environment.ts';
import type { Checkout } from './ports.ts';

const SNAPSHOT_LIMIT_BYTES = 256 * 1024;
const LINKED_WORKTREE = '.worktrees/session';
const COMMIT_SETTINGS = [
  'user.name=Refiner',
  'user.email=refiner@example.com',
  'commit.gpgSign=false',
  'core.hooksPath=/dev/null',
  'core.excludesFile=/dev/null',
].flatMap((setting) => ['-c', setting]);
const NEVER_SNAPSHOT = ['.git', '.eval', '.github/hooks'];

interface Scope {
  readonly root: AbsolutePath;
  readonly skillRoot: string;
}

export type WorkspacePorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface WorkspaceOptions {
  readonly repo: AbsolutePath;
  readonly skill: string;
  readonly ref: string;
  readonly skillDir: string;
  readonly fixture?: AbsolutePath;
  readonly checkout?: Checkout;
  readonly parent?: AbsolutePath;
}

export interface Workspace {
  readonly root: AbsolutePath;
  snapshot(): Record<string, string>;
  refs(): Promise<Record<string, string>>;
  remove(): void;
}

async function execute(ports: WorkspacePorts, cwd: AbsolutePath, commandLine: readonly string[]): Promise<string> {
  const [command = '', ...args] = commandLine;
  const result = await ports.proc.run({
    command,
    args,
    cwd,
    environment: gitEnvironment(ports.machine),
    output: 'capture',
  });
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || `${command} ${args.join(' ')} exited with ${result.code}`);
  }
  return result.stdout;
}

async function archiveSkill(ports: WorkspacePorts, options: WorkspaceOptions, tarball: AbsolutePath): Promise<void> {
  try {
    const target = ['archive', '--format=tar', `--output=${tarball}`, options.ref, `skills/${options.skill}`];
    await execute(ports, options.repo, ['git', ...target]);
  } catch (error) {
    throw new Error(
      `cannot install ${options.skill} at ${options.ref}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

async function installSkill(ports: WorkspacePorts, options: WorkspaceOptions, root: AbsolutePath): Promise<void> {
  const stage = under(root, '.eval', 'stage');
  ports.fs.makeDirectory(stage, false);
  const tarball = under(root, '.eval', 'skill.tar');
  await archiveSkill(ports, options, tarball);
  await execute(ports, root, ['tar', '-xf', tarball, '-C', stage]);
  const target = under(root, options.skillDir, options.skill);
  ports.fs.makeDirectory(under(root, options.skillDir), false);
  if (ports.fs.rename(under(stage, 'skills', options.skill), target) !== 'renamed') {
    throw new Error(`cannot install ${options.skill} at ${options.ref}: the archive holds no skills/${options.skill}`);
  }
}

function isHidden(relative: string, skillRoot: string): boolean {
  return [...NEVER_SNAPSHOT, skillRoot].some((hidden) => relative === hidden || relative.startsWith(`${hidden}/`));
}

function fileText(fs: Fs, full: AbsolutePath): string | undefined {
  const read = fs.read(full);
  if (read.kind !== 'text') return undefined;
  return new TextEncoder().encode(read.text).length <= SNAPSHOT_LIMIT_BYTES ? read.text : undefined;
}

function collectEntry(fs: Fs, scope: Scope, found: { full: AbsolutePath; listed: EntryKind }): Record<string, string> {
  const relative = relativeTo(scope.root, found.full).split('\\').join('/');
  if (isHidden(relative, scope.skillRoot)) return {};
  const kind = found.listed === 'symlink' ? fs.kindOf(found.full, true) : found.listed;
  if (kind === 'directory') return collect(fs, scope, found.full);
  const text = kind === 'file' ? fileText(fs, found.full) : undefined;
  return text === undefined ? {} : { [relative]: text };
}

function collect(fs: Fs, scope: Scope, directory: AbsolutePath): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of fs.list(directory) ?? []) {
    Object.assign(files, collectEntry(fs, scope, { full: under(directory, entry.name), listed: entry.kind }));
  }
  return files;
}

function copyFixture(fs: Fs, fixture: AbsolutePath, scope: { options: WorkspaceOptions; root: AbsolutePath }): void {
  const { options, root } = scope;
  const skillFolder = `${options.skillDir}/${options.skill}`;
  if (fs.kindOf(under(fixture, skillFolder), true) !== undefined) {
    throw new Error(
      `fixture ${fixture} holds ${skillFolder}; the skill is installed from the ref, so the fixture must not carry it`,
    );
  }
  copyTree(fs, fixture, root);
}

async function listRefs(ports: WorkspacePorts, root: AbsolutePath): Promise<Record<string, string>> {
  const listed = await execute(ports, root, ['git', 'for-each-ref', '--format=%(refname) %(objectname)']);
  const entries = listed
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => line.split(' ') as [string, string]);
  return Object.fromEntries(entries);
}

function makeRoot(ports: WorkspacePorts, parent: AbsolutePath | undefined): AbsolutePath {
  if (parent === undefined) {
    const made = ports.fs.makeTemporaryDirectory('evals-');
    return ports.fs.realPath(made) ?? made;
  }
  const root = under(parent, `evals-${ports.machine.randomId().slice(0, 8)}`);
  ports.fs.makeDirectory(root, false);
  return ports.fs.realPath(root) ?? root;
}

async function linkWorktree(ports: WorkspacePorts, main: AbsolutePath): Promise<AbsolutePath> {
  const commands = [
    ['add', '--all'],
    ['commit', '--quiet', '--allow-empty', '--message', 'Set up the project'],
    ['worktree', 'add', '--quiet', '-b', 'session', LINKED_WORKTREE],
  ];
  for (const command of commands) await execute(ports, main, ['git', ...COMMIT_SETTINGS, ...command]);
  return under(main, LINKED_WORKTREE);
}

async function prepareCheckout(
  ports: WorkspacePorts,
  options: WorkspaceOptions,
  main: AbsolutePath,
): Promise<AbsolutePath> {
  await execute(ports, main, ['git', 'init', '-q']);
  if (options.checkout !== 'linked-worktree') {
    await installSkill(ports, options, main);
    if (options.fixture !== undefined) copyFixture(ports.fs, options.fixture, { options, root: main });
    return main;
  }
  if (options.fixture !== undefined) copyFixture(ports.fs, options.fixture, { options, root: main });
  const worktree = await linkWorktree(ports, main);
  await installSkill(ports, options, worktree);
  return worktree;
}

export async function createWorkspace(ports: WorkspacePorts, options: WorkspaceOptions): Promise<Workspace> {
  const main = makeRoot(ports, options.parent);
  let root: AbsolutePath;
  try {
    root = await prepareCheckout(ports, options, main);
  } catch (error) {
    ports.fs.remove(main);
    throw error;
  }
  const scope: Scope = { root, skillRoot: `${options.skillDir}/${options.skill}` };
  return {
    root,
    snapshot: () => collect(ports.fs, scope, root),
    refs: () => listRefs(ports, root),
    remove: () => ports.fs.remove(main),
  };
}
