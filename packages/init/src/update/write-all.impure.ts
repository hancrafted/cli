import type { InterruptSignal } from '@hancrafted/kernel';
import { checkpoint } from '../apply/rollback.impure.ts';
import type { ApplyContext } from '../apply/session.types.ts';
import { Stopped } from '../apply/stopped.pure.ts';
import { undo } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import type { Action } from '../plan/plan.types.ts';
import { HarnessStop } from '../detect/guard.pure.ts';
import { treeState } from '../detect/tree.impure.ts';
import type { TreeState } from '../detect/tree.types.ts';
import { digester } from './digest.pure.ts';
import { planEdits } from './edits.pure.ts';
import { runEffects } from './effects.impure.ts';
import type { Proposal } from './proposal.types.ts';
import { skillTrees } from './trees.impure.ts';
import { actionsOf, writeEdits, writeManifestFile } from './write-edits.impure.ts';

const DIRTY =
  'update: the working tree has uncommitted changes. Commit or stash them first, so a failed update can put the tree back. Nothing was changed.';

const NOT_A_REPOSITORY =
  'update: this folder is not a git repository, so a failed update could not be put back. Nothing was changed.';

const SIGNAL_LANDING_MILLISECONDS = 10;

async function cleanTree({ ports, cwd }: Session): Promise<TreeState> {
  const tree = await treeState(ports, cwd);
  if (tree.kind === 'folder') throw new HarnessStop(NOT_A_REPOSITORY);
  if (!tree.clean) throw new HarnessStop(DIRTY);
  return tree;
}

async function writeThenEffects(
  { proposal, actions }: { proposal: Proposal; actions: readonly Action[] },
  context: ApplyContext,
  session: Session,
): Promise<void> {
  const { ports, cwd } = session;
  writeEdits(actions, context);
  const notices = await runEffects(proposal.effects, { context, labels: proposal.labels });
  const after = skillTrees({ fs: ports.fs, cwd }, [...proposal.refreshed], digester(ports.hash));
  writeManifestFile(proposal.manifestWith(after), context);
  for (const message of notices) session.io.out(`warning: ${message}\n`);
}

function contextOf(session: Session, interrupted: () => boolean): ApplyContext {
  const { ports, cwd } = session;
  return { ports, cwd, defaultBranch: '', interrupted, log: (message) => session.io.out(`  ${message}\n`) };
}

export async function writeAll(proposal: Proposal, session: Session): Promise<void> {
  const { ports, cwd } = session;
  let interruptedBy: InterruptSignal | undefined;
  const stop = ports.machine.onInterrupt((signal) => {
    interruptedBy ??= signal;
  });
  const stopIfInterrupted = (): void => {
    if (interruptedBy !== undefined) throw new Stopped();
  };
  try {
    const tree = await cleanTree(session);
    const actions = actionsOf(planEdits(proposal.entries, proposal.textOf), proposal.manifestText);
    const restore = await checkpoint(ports, cwd, { tree, actions });
    try {
      stopIfInterrupted();
      const context = contextOf(session, () => interruptedBy !== undefined);
      await writeThenEffects({ proposal, actions }, context, session);
      await ports.clock.sleep(SIGNAL_LANDING_MILLISECONDS);
      stopIfInterrupted();
    } catch (error) {
      throw await undo(error, { signal: interruptedBy, command: 'update' }, restore);
    }
  } finally {
    stop();
  }
}
