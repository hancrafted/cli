import { spawnSync } from 'node:child_process';
import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import { type Setup, type Support, SYSTEM_TOOLS } from '../../../../tooling/acceptance/cases.ts';
import { runHancrafted, type Variables, writeFiles } from '../../../../tooling/acceptance/hancrafted.ts';
import {
  addBranches,
  addRemote,
  addWorktreeOfHook,
  commitAll,
  forgetChecks,
  gitIn,
  installHook,
  listChecksInOrder,
  moveInto,
  observe,
  setStepsAside,
  take,
  words,
} from './repository.ts';

type Change = (project: string) => void;

const NOTHING: Change = () => undefined;
const LONG_AGO_SECONDS = 1_000_000_000;

function startRepository(project: string): void {
  gitIn(project, 'config', 'user.name', 'Test');
  gitIn(project, 'config', 'user.email', 'test@example.com');
  setStepsAside(project);
}

const branchTopic =
  (last: Change = NOTHING, beforeEdits: Change = NOTHING): Setup =>
  (project) => {
    startRepository(project);
    commitAll(project, 'first');
    gitIn(project, 'switch', '--quiet', '--create', 'topic');
    if (take(project, 'commit')) commitAll(project, 'change');
    addBranches(project);
    if (take(project, 'stage')) gitIn(project, 'add', '--all');
    beforeEdits(project);
    take(project, 'edit');
    last(project);
  };

function withPushHook(project: string): void {
  addRemote(project);
  installHook(project, 'pre-push');
}

function verifyPushByHand(project: string, exit: number): void {
  const { status, stdout, stderr } = runHancrafted(['verify', 'push'], {
    cwd: project,
    env: { PATH: SYSTEM_TOOLS },
  });
  if (status !== exit) throw new Error(`verify push exited ${status}: ${stdout}${stderr}`);
  forgetChecks(project);
}

const afterVerifyPush =
  (exit: number, afterwards: Change = NOTHING): Change =>
  (project) => {
    withPushHook(project);
    verifyPushByHand(project, exit);
    afterwards(project);
    if (take(project, 'after/commit')) commitAll(project, 'after');
    take(project, 'after/edit');
  };

function besideOtherHooks(project: string): Variables {
  const state = join(project, '.git/state');
  branchTopic((topic) => installHook(topic, 'pre-commit'))(project);
  addWorktreeOfHook(project, state, { name: 'of-a-running-hook', pid: process.pid });
  addWorktreeOfHook(project, state, { name: 'of-a-stopped-hook', pid: spawnSync('true').pid });
  return { HANCRAFTED_STATE_DIRECTORY: state };
}

function mainAheadOfOrigin(project: string): void {
  startRepository(project);
  commitAll(project, 'first');
  gitIn(project, 'update-ref', 'refs/remotes/origin/main', 'main');
  if (take(project, 'commit')) commitAll(project, 'change');
}

function undoEdits(project: string): void {
  gitIn(project, 'reset', '--quiet', '--hard');
  gitIn(project, 'clean', '--quiet', '--force');
}

function renameMainToTrunkOfOrigin(project: string): void {
  gitIn(project, 'update-ref', 'refs/remotes/origin/trunk', 'main');
  gitIn(project, 'branch', '--quiet', '--delete', '--force', 'main');
}

const inFolderApp =
  (setup: Setup): Setup =>
  (project) => {
    setStepsAside(project);
    moveInto(project, 'app');
    return setup(project);
  };

const setups: Readonly<Record<string, Setup>> = {
  'branch topic': branchTopic(),
  'branch topic, the checks are listed in the order in which they start': branchTopic(listChecksInOrder),
  'branch topic, the project is in the folder app': inFolderApp(branchTopic()),
  'main is one commit ahead of origin/main': mainAheadOfOrigin,
  'branch topic, src/sum.ts moved to docs/sum.md in a commit': branchTopic((project) => {
    gitIn(project, 'mv', 'src/sum.ts', 'docs/sum.md');
    commitAll(project, 'move');
  }),
  'branch topic, origin/HEAD is trunk': branchTopic((project) => {
    renameMainToTrunkOfOrigin(project);
    gitIn(project, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk');
  }),
  'branch topic, init.defaultBranch is trunk': branchTopic((project) => {
    renameMainToTrunkOfOrigin(project);
    gitIn(project, 'config', 'init.defaultBranch', 'trunk');
  }),
  'branch topic, core.hooksPath is .githooks': branchTopic((project) =>
    gitIn(project, 'config', 'core.hooksPath', '.githooks'),
  ),
  'branch topic, core.hooksPath is .husky/_': branchTopic((project) =>
    gitIn(project, 'config', 'core.hooksPath', '.husky/_'),
  ),
  'branch topic, core.bare is true': branchTopic((project) => gitIn(project, 'config', 'core.bare', 'true')),
  'branch topic, core.symlinks is false': branchTopic((project) => gitIn(project, 'config', 'core.symlinks', 'false')),
  'branch topic, bundle.js is from long ago': branchTopic((project) =>
    utimesSync(join(project, 'bundle.js'), LONG_AGO_SECONDS, LONG_AGO_SECONDS),
  ),
  'branch topic, the pre-commit hook was skipped': branchTopic((project) =>
    writeFiles(project, {
      '.git/hancrafted/skipped/pre-commit':
        'hook=pre-commit\ntool=hancrafted\ncommand=hancrafted verify commit\nskipped_at=2026-01-01T00:00:00Z\nhead=\n',
    }),
  ),
  'branch topic with the pre-commit hook': branchTopic((project) => installHook(project, 'pre-commit')),
  'branch topic with the pre-commit hook, beside worktrees of a running and of a stopped hook': besideOtherHooks,
  'nothing is committed, with the pre-commit hook': (project) => {
    startRepository(project);
    gitIn(project, 'add', '--all');
    installHook(project, 'pre-commit');
  },
  'branch topic with the pre-push hook': branchTopic(withPushHook),
  'branch topic with the pre-push hook, tag v1 on the branch broken': branchTopic((project) => {
    withPushHook(project);
    gitIn(project, 'tag', '--annotate', 'v1', '--message', 'version 1', 'broken');
  }),
  'branch topic with the pre-push hook, topic is pushed without it': branchTopic((project) => {
    withPushHook(project);
    gitIn(project, 'push', '--quiet', '--no-verify', 'origin', 'topic');
  }),
  'the pre-push hook let topic through': branchTopic((project) => {
    withPushHook(project);
    gitIn(project, 'push', '--quiet', 'origin', 'topic');
    forgetChecks(project);
  }),
  'verify push passed': branchTopic(afterVerifyPush(0)),
  'verify push failed': branchTopic(afterVerifyPush(1)),
  'verify push passed with the edits, then they were undone': branchTopic(afterVerifyPush(0, undoEdits)),
  'verify push passed with an edit that git status does not show': branchTopic(afterVerifyPush(0), (project) =>
    gitIn(project, 'update-index', '--assume-unchanged', 'src/sum.ts'),
  ),
};

export const support: Support = { setups, observe, words };
