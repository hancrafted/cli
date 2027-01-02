import type { InterruptSignal } from '@hancrafted/kernel';

import { checkpoint } from '../apply/rollback.impure.ts';
import type { ApplyContext } from '../apply/session.types.ts';
import { Stopped } from '../apply/stopped.pure.ts';
import { undo } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import { CONFIG_FILE } from '../config/config-choices.pure.ts';
import { HarnessStop } from '../detect/guard.pure.ts';
import { treeState } from '../detect/tree.impure.ts';
import type { TreeState } from '../detect/tree.types.ts';
import type { Action } from '../plan/plan.types.ts';
import { planEdits } from './edits.pure.ts';
import type { Edits } from './edits.types.ts';
import { runEffects } from './effects.impure.ts';
import type { Effect, Ran } from './effects.types.ts';
import { labelsRecord } from './labels.pure.ts';
import { serializeManifest } from './manifest.pure.ts';
import type { Proposal } from './proposal.types.ts';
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

const RETRY: readonly Effect[] = [{ kind: 'labels' }];

const effectsToRun = ({ effects, labelsStatus }: Proposal): readonly Effect[] =>
  labelsStatus === 'retry' ? [...effects, ...RETRY] : effects;

function manifestAfter(proposal: Proposal, { labelsCreated }: Ran): string {
  const { manifest, labelsWanted } = proposal;
  const labels = labelsCreated === undefined ? manifest.labels : labelsRecord(labelsWanted, labelsCreated);
  return serializeManifest({ ...manifest, ...(labels === undefined ? {} : { labels }) });
}

async function writeThenEffects(
  { proposal, actions }: { proposal: Proposal; actions: readonly Action[] },
  context: ApplyContext,
  session: Session,
): Promise<void> {
  writeEdits(actions, context);
  const ran = await runEffects(effectsToRun(proposal), { context, labels: proposal.labels });
  writeManifestFile(manifestAfter(proposal, ran), context);
  for (const message of ran.notices) session.io.out(`warning: ${message}\n`);
  for (const note of ran.notes ?? []) session.io.out(`${note}\n`);
}

function contextOf(session: Session, interrupted: () => boolean): ApplyContext {
  const { ports, cwd } = session;
  return { ports, cwd, defaultBranch: '', interrupted, log: (message) => session.io.out(`  ${message}\n`) };
}

const LABELS_NOT_RETRIED =
  'update: the tracker labels were not retried: the working tree has uncommitted changes, or is not a git repository. Commit, then run update again.';

interface Checkpointing {
  readonly session: Session;
  readonly tree: TreeState;
  readonly actions: readonly Action[];
  readonly command: 'init' | 'update';
}

async function underCheckpoint(
  { session, tree, actions, command }: Checkpointing,
  body: (context: ApplyContext) => Promise<void>,
): Promise<void> {
  const { ports, cwd } = session;
  let interruptedBy: InterruptSignal | undefined;
  const stop = ports.machine.onInterrupt((signal) => {
    interruptedBy ??= signal;
  });
  const stopIfInterrupted = (): void => {
    if (interruptedBy !== undefined) throw new Stopped();
  };
  try {
    const restore = await checkpoint(ports, cwd, { tree, actions });
    try {
      stopIfInterrupted();
      await body(contextOf(session, () => interruptedBy !== undefined));
      await ports.clock.sleep(SIGNAL_LANDING_MILLISECONDS);
      stopIfInterrupted();
    } catch (error) {
      throw await undo(error, { signal: interruptedBy, command }, restore);
    }
  } finally {
    stop();
  }
}

function editsIn({ entries, textOf, config }: Proposal): Edits {
  const { files, links } = planEdits(entries, textOf);
  return { files: config === undefined ? files : new Map([...files, [CONFIG_FILE, config.text]]), links };
}

export async function writeAll(
  proposal: Proposal,
  session: Session,
  command: 'init' | 'update' = 'update',
): Promise<void> {
  const tree = await cleanTree(session);
  const actions = actionsOf(editsIn(proposal), serializeManifest(proposal.manifest));
  await underCheckpoint({ session, tree, actions, command }, (context) =>
    writeThenEffects({ proposal, actions }, context, session),
  );
}

export async function retryLabels(proposal: Proposal, session: Session): Promise<void> {
  const tree = await treeState(session.ports, session.cwd);
  if (tree.kind === 'folder' || !tree.clean) {
    session.io.out(`${LABELS_NOT_RETRIED}\n`);
    return;
  }
  const before = serializeManifest(proposal.manifest);
  const actions = actionsOf({ files: new Map(), links: new Map() }, before);
  await underCheckpoint({ session, tree, actions, command: 'update' }, async (context) => {
    const ran = await runEffects(RETRY, { context, labels: proposal.labels });
    const text = manifestAfter(proposal, ran);
    if (text !== before) writeManifestFile(text, context);
    for (const message of ran.notices) session.io.out(`warning: ${message}\n`);
  });
}
