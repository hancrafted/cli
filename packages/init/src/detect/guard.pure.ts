import type { Facts } from './facts.types.ts';
import type { TreeState } from './tree.types.ts';

export class HarnessStop extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HarnessStop';
  }
}

export function assertCanApply(facts: Facts): void {
  if (facts.packageManager !== 'npm') {
    throw new HarnessStop(
      `Package manager "${facts.packageManager}" is not supported yet (npm only). Nothing was changed.`,
    );
  }
  if (facts.host !== 'github' && facts.host !== 'none') {
    throw new HarnessStop(
      `The origin remote is on ${facts.remoteHost ?? facts.host}. init works with a GitHub origin or with no origin remote, ` +
        'because it writes GitHub Actions workflows and creates issue labels with gh. Point origin at GitHub, or ' +
        'remove the origin remote, and run init again. Nothing was changed.',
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
  if (tree.kind === 'repository' && !tree.clean) throw new HarnessStop(DIRTY);
  if (tree.kind === 'folder' && !tree.empty) throw new HarnessStop(NOT_A_REPOSITORY);
}

export function assertNotInitialised(manifestPath: string, present: boolean): void {
  if (!present) return;
  throw new HarnessStop(
    `${manifestPath} exists, so a hancrafted run already set this project up. To bring it up to date, run ` +
      '`hancrafted update`. Nothing was changed.',
  );
}

export function assertNoConflicts(conflicts: readonly string[]): void {
  if (conflicts.length === 0) return;
  throw new HarnessStop(
    `init never replaces what a project already has, and these conflicts stand:\n` +
      `${conflicts.join('\n')}\n` +
      'Move or rename each file named, or edit the value back, and run init again. To keep a file as it is and let ' +
      'init write the rest, run `init --keep=<path>[,<path>...]`; a keep holds every tool part of that path, and init ' +
      "then writes with update's writer and runs none of its commands. --keep takes no symbolic link, folder or git setting. " +
      'Nothing was changed.',
  );
}
