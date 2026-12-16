import type { Session } from '../command/session.types.ts';
import { effectLine } from './effects.pure.ts';
import { MANIFEST_PATH } from './manifest.pure.ts';
import type { Proposal } from './proposal.types.ts';
import { folderLines, report } from './report.pure.ts';
import type { CommandName, Counts } from './report.types.ts';

const LABELS_PENDING =
  'warning: the tracker labels are not created yet (gh could not create them); update retries them with gh';

interface Shows {
  readonly check: boolean;
  readonly command: CommandName;
}

function summaryOf(
  { changes, effects, conflicts }: Counts,
  { command, version }: { command: CommandName; version: string },
) {
  if (changes === 0 && conflicts === 0 && effects === 0) return `${command}: already at ${version}`;
  return `${command}: ${changes} change(s), ${effects} effect(s), ${conflicts} conflict(s)`;
}

export function show(session: Session, proposal: Proposal, { check, command }: Shows): Counts {
  const { entries, effects, folders, manifestChanged, notes, textOf } = proposal;
  const { io, version } = session;
  const { lines, changes, conflicts } = report(entries, textOf, command);
  for (const note of notes) io.out(`${note}\n`);
  for (const line of [...lines, ...folders.flatMap(folderLines)]) io.out(`${line}\n`);
  for (const effect of effects) io.out(`${effectLine(effect)}\n`);
  if (manifestChanged) io.out(`record ${MANIFEST_PATH}\n`);
  if (check && proposal.labelsStatus === 'retry') io.out(`${LABELS_PENDING}\n`);
  const counts = {
    changes: changes + Number(manifestChanged),
    effects: effects.length,
    conflicts: conflicts + folders.length,
  };
  io.out(`${summaryOf(counts, { command, version })}\n`);
  return counts;
}
