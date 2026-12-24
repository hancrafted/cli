import type { AbsolutePath, EntryKind, Fs, Ports } from '@hancrafted/kernel';
import { relativeTo, under } from './absolute.pure.ts';
import { copyTree } from './copy-tree.ts';
import { execute, installSkills, type Installed } from './install-skills.ts';
import type { Snapshot } from './run-metadata.pure.ts';
import type { SkillInstall } from './skill-install.types.ts';

const SNAPSHOT_LIMIT_BYTES = 256 * 1024;
const NEVER_SNAPSHOT = ['.git', '.eval', '.github/hooks'];

interface Scope {
  readonly root: AbsolutePath;
  readonly hidden: readonly string[];
}

export type WorkspacePorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface WorkspaceOptions {
  readonly repo: AbsolutePath;
  readonly install: SkillInstall;
  readonly ref: string;
  readonly skillDir: string;
  readonly agentId: string;
  readonly fixture?: AbsolutePath;
  readonly parent?: AbsolutePath;
}

export interface Workspace {
  readonly root: AbsolutePath;
  snapshot(): Snapshot;
  refs(): Promise<Record<string, string>>;
  remove(): void;
}

function isHidden(relative: string, hidden: readonly string[]): boolean {
  return [...NEVER_SNAPSHOT, ...hidden].some((path) => relative === path || relative.startsWith(`${path}/`));
}

function fileText(fs: Fs, full: AbsolutePath): string | undefined {
  const read = fs.read(full);
  if (read.kind !== 'text') return undefined;
  return new TextEncoder().encode(read.text).length <= SNAPSHOT_LIMIT_BYTES ? read.text : undefined;
}

interface FoundFile {
  readonly path: string;
  readonly text: string | undefined;
}

function filesAt(fs: Fs, scope: Scope, found: { full: AbsolutePath; listed: EntryKind }): FoundFile[] {
  const path = relativeTo(scope.root, found.full).split('\\').join('/');
  if (isHidden(path, scope.hidden)) return [];
  const kind = found.listed === 'symlink' ? fs.kindOf(found.full, true) : found.listed;
  if (kind === 'directory') return filesIn(fs, scope, found.full);
  return kind === 'file' ? [{ path, text: fileText(fs, found.full) }] : [];
}

const filesIn = (fs: Fs, scope: Scope, directory: AbsolutePath): FoundFile[] =>
  (fs.list(directory) ?? []).flatMap((entry) =>
    filesAt(fs, scope, { full: under(directory, entry.name), listed: entry.kind }),
  );

function snapshotOf(fs: Fs, scope: Scope): Snapshot {
  const found = filesIn(fs, scope, scope.root);
  return {
    files: Object.fromEntries(found.flatMap(({ path, text }) => (text === undefined ? [] : [[path, text]]))),
    unshown: found.filter(({ text }) => text === undefined).map(({ path }) => path),
  };
}

function copyFixture(fs: Fs, fixture: AbsolutePath, scope: { installed: Installed; root: AbsolutePath }): void {
  const carried = scope.installed.reserved.find((path) => fs.kindOf(under(fixture, path), true) !== undefined);
  if (carried !== undefined) {
    throw new Error(
      `fixture ${fixture} holds ${carried}; the skill is installed from the ref, so the fixture must not carry it`,
    );
  }
  copyTree(fs, fixture, scope.root);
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

async function populate(ports: WorkspacePorts, options: WorkspaceOptions, root: AbsolutePath): Promise<Installed> {
  await execute(ports, root, ['git', 'init', '-q']);
  const installed = await installSkills(ports, options, root);
  if (options.fixture !== undefined) copyFixture(ports.fs, options.fixture, { installed, root });
  return installed;
}

export async function createWorkspace(ports: WorkspacePorts, options: WorkspaceOptions): Promise<Workspace> {
  const root = makeRoot(ports, options.parent);
  const installed = await populate(ports, options, root).catch((error: unknown) => {
    ports.fs.remove(root);
    throw error;
  });
  const scope: Scope = { root, hidden: installed.hidden };
  return {
    root,
    snapshot: () => snapshotOf(ports.fs, scope),
    refs: () => listRefs(ports, root),
    remove: () => ports.fs.remove(root),
  };
}
