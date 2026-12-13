import type { Facts } from '../plan/facts.types.ts';
import type { StopReason } from './guard.types.ts';
import type { TreeState } from './tree.types.ts';

export class HarnessStop extends Error {
  readonly reason: StopReason;

  constructor(message: string, reason: StopReason) {
    super(message);
    this.name = 'HarnessStop';
    this.reason = reason;
  }
}

export function assertCanApply(facts: Facts): void {
  if (facts.packageManager !== 'npm') {
    throw new HarnessStop(
      `Package manager "${facts.packageManager}" is not supported yet (npm only). Nothing was changed.`,
      'unsupported',
    );
  }
  if (facts.host !== 'github' && facts.host !== 'none') {
    throw new HarnessStop(
      `Git host "${facts.host}" is not supported yet (GitHub only). Nothing was changed.`,
      'unsupported',
    );
  }
  if (facts.existing.length) {
    const found = facts.existing.map((finding) => `  - ${finding.where}: ${finding.what}`).join('\n');
    throw new HarnessStop(
      `Found an existing harness or toolchain. This CLI only sets up new projects.\n${found}\n` +
        'Upgrading an existing harness is not supported yet. Nothing was changed.',
      'brownfield',
    );
  }
}

const DIRTY =
  'The working tree has uncommitted changes. init changes many files, so commit or stash your changes first; ' +
  'then a failed init can put the tree back exactly. Nothing was changed.';

const NOT_A_REPOSITORY =
  'This folder is not empty, and git does not hold its files: it is not a git repository, or a parent repository ' +
  'ignores it or does not track it. Run `git init` and commit your files first, so init can never lose them, or ' +
  'run init in an empty folder. Nothing was changed.';

export function assertSafeTree(tree: TreeState): void {
  if (tree.kind === 'repository' && !tree.clean) throw new HarnessStop(DIRTY, 'unsafe-tree');
  if (tree.kind === 'folder' && !tree.empty) throw new HarnessStop(NOT_A_REPOSITORY, 'unsafe-tree');
}

export function assertNoConflicts(conflicts: readonly string[]): void {
  if (conflicts.length === 0) return;
  throw new HarnessStop(
    `init never replaces what a project already has, and these would be replaced:\n` +
      `${conflicts.map((conflict) => `  - ${conflict}`).join('\n')}\n` +
      'Move or rename each file named, and remove or rename each script or value named; then commit, and run init ' +
      'again. Nothing was changed.',
    'conflict',
  );
}
