import type { PreparedCommit } from '@hancrafted/kernel';
import { reasonOf } from '../command/reason-of.pure.ts';
import { cloneOf } from './clones.impure.ts';
import type { Side } from './replay-result.types.ts';
import type { Opened, Replaying } from './replay-run.types.ts';
import type { PlannedRun } from './runs.types.ts';

export const commitOf = ({ case: { before, after } }: PlannedRun, side: Side): string =>
  side === 'old' ? before : after;

export async function closeCopy({ note }: Replaying, { id }: PlannedRun, prepared: PreparedCommit): Promise<void> {
  try {
    await prepared.close();
  } catch (error) {
    note(id, `a copy could not be removed: ${reasonOf(error)}`);
  }
}

async function openedOnce(replaying: Replaying, planned: PlannedRun, side: Side): Promise<Opened> {
  const { ports, clones, prepare } = replaying;
  const { repository } = planned.case;
  const place = { repository: cloneOf(clones, repository), commit: commitOf(planned, side) };
  const startedAt = ports.clock.now();
  try {
    const prepared = await ports.checkWorkshop.prepare(place, prepare[repository] ?? []);
    if (prepared.problem === undefined) return { kind: 'ready', prepared, milliseconds: ports.clock.now() - startedAt };
    await closeCopy(replaying, planned, prepared);
    return { kind: 'trouble', problem: prepared.problem };
  } catch (error) {
    return { kind: 'trouble', problem: reasonOf(error) };
  }
}

export async function openCopy(replaying: Replaying, planned: PlannedRun, side: Side): Promise<Opened> {
  const first = await openedOnce(replaying, planned, side);
  return first.kind === 'ready' ? first : openedOnce(replaying, planned, side);
}
