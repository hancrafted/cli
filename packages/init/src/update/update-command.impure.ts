import type { ExitCode } from '@hancrafted/kernel';
import { EXIT_ON_SIGNAL, Interrupted, messageOf } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import { HarnessStop } from '../detect/guard.pure.ts';
import type { UpdateArgs } from './args.types.ts';
import { effectLine } from './effects.pure.ts';
import { MANIFEST_PATH } from './manifest.pure.ts';
import { propose } from './propose.impure.ts';
import type { Proposal } from './proposal.types.ts';
import type { FolderConflict } from './skill-install.types.ts';
import { report } from './report.pure.ts';
import { UpdateStop } from './update-stop.pure.ts';
import { retryLabels, writeAll } from './write-all.impure.ts';

type UpdateRun = Extract<UpdateArgs, { kind: 'update' }>;

const REFUSED = 'update: nothing was changed. Resolve each conflict, or run update --force to take them.\n';

const REFUSED_FOLDERS =
  'update: nothing was changed. Resolve each conflict as its line says; a bare --force takes only file conflicts, a skill folder needs the --force=<folder> its line names.\n';

const REFUSED_RESHAPED =
  'update: nothing was changed. Resolve each conflict as its line says; no --force takes a value of another type, so change it back or hold the file with --keep=<path>.\n';

function refusalOf({ entries, folders }: Proposal): string {
  if (entries.some(({ reshaped }) => reshaped !== undefined)) return REFUSED_RESHAPED;
  return folders.length > 0 ? REFUSED_FOLDERS : REFUSED;
}

interface Counts {
  readonly changes: number;
  readonly effects: number;
  readonly conflicts: number;
}

function summaryOf({ changes, effects, conflicts }: Counts, version: string): string {
  if (changes === 0 && conflicts === 0 && effects === 0) return `update: already at ${version}`;
  return `update: ${changes} change(s), ${effects} effect(s), ${conflicts} conflict(s)`;
}

const MIGRATION =
  '    skills-lock.json is version 1, so update cannot tell an edited skill folder from an installed one; run npx skills@1.9.1 experimental_install once to migrate it (it restores each folder that does not match the lock), commit, and run update again';

function folderLines({ path, replacedBy }: FolderConflict): string[] {
  if (replacedBy === 'migration') return [`conflict unmigrated file:${path}`, MIGRATION];
  const effect =
    replacedBy === 'pinned' ? 'put back the version skills-lock.json pins' : 'delete it to put a link there';
  return [`conflict edited folder:${path}`, `    the skills install would ${effect}; --force=${path} takes it`];
}

const LABELS_PENDING =
  'warning: the tracker labels are not created yet (gh could not create them); update retries them with gh';

function show(session: Session, proposal: Proposal, check: boolean): Counts {
  const { entries, effects, folders, manifestChanged, notes, textOf } = proposal;
  const { io, version } = session;
  const { lines, changes, conflicts } = report(entries, textOf);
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
  io.out(`${summaryOf(counts, version)}\n`);
  return counts;
}

const drifted = ({ changes, effects, conflicts }: Counts): boolean => changes > 0 || effects > 0 || conflicts > 0;

async function update(args: UpdateRun, session: Session): Promise<ExitCode> {
  const proposal = await propose(args, session);
  const counts = show(session, proposal, args.check);
  if (args.check) return drifted(counts) ? 1 : 0;
  if (counts.conflicts > 0) {
    session.io.err(refusalOf(proposal));
    return 1;
  }
  if (drifted(counts)) await writeAll(proposal, session);
  else if (proposal.labelsStatus === 'retry') await retryLabels(proposal, session);
  return 0;
}

export async function runUpdate(args: UpdateRun, session: Session): Promise<ExitCode> {
  try {
    return await update(args, session);
  } catch (error) {
    if (error instanceof UpdateStop) {
      session.io.err(`${error.message}\n`);
      return error.code;
    }
    if (error instanceof HarnessStop) {
      session.io.err(`${error.message}\n`);
      return 1;
    }
    session.io.err(`update: ${messageOf(error)}\n`);
    return error instanceof Interrupted ? EXIT_ON_SIGNAL[error.signal] : 3;
  }
}
