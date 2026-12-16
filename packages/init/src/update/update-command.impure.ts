import type { ExitCode } from '@hancrafted/kernel';
import { EXIT_ON_SIGNAL, Interrupted, messageOf } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import { HarnessStop } from '../detect/guard.pure.ts';
import type { UpdateArgs } from './args.types.ts';
import { adoptReport } from './adopt.pure.ts';
import { digester } from './digest.pure.ts';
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
  'update: nothing was changed. Resolve each conflict as its line says; no --force takes a value of another type or a file that is not JSON. Edit it back first; --keep=<path> holds every tool part of the whole file from then on.\n';

function refusalOf({ entries, folders }: Proposal): string {
  if (entries.some(({ reshaped }) => reshaped !== undefined)) return REFUSED_RESHAPED;
  return folders.length > 0 ? REFUSED_FOLDERS : REFUSED;
}

interface Counts {
  readonly changes: number;
  readonly effects: number;
  readonly conflicts: number;
}

function summaryOf({ changes, effects, conflicts }: Counts, { command, version }: Shown): string {
  if (changes === 0 && conflicts === 0 && effects === 0) return `${command}: already at ${version}`;
  return `${command}: ${changes} change(s), ${effects} effect(s), ${conflicts} conflict(s)`;
}

export function folderLines({ path, replacedBy }: FolderConflict): string[] {
  const effect =
    replacedBy === 'pinned' ? 'put back the version skills-lock.json pins' : 'delete it to put a link there';
  return [`conflict edited folder:${path}`, `    the skills install would ${effect}; --force=${path} takes it`];
}

const LABELS_PENDING =
  'warning: the tracker labels are not created yet (gh could not create them); update retries them with gh';

interface Shows {
  readonly check: boolean;
  readonly command: string;
}

interface Shown {
  readonly command: string;
  readonly version: string;
}

export function show(session: Session, proposal: Proposal, { check, command }: Shows): Counts {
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
  io.out(`${summaryOf(counts, { command, version })}\n`);
  return counts;
}

const drifted = ({ changes, effects, conflicts }: Counts): boolean => changes > 0 || effects > 0 || conflicts > 0;

const ADOPT_UNANSWERED =
  'adopt: nothing was recorded. Answer each line that says "answer with": --keep=<path> for a part you own, --force=<path> to take the shipped text. The run with those answers records the manifest.\n';

const ADOPT_NOTHING_TO_ANSWER =
  'adopt: nothing was recorded, and no part needs an answer. Run update --adopt --force to create what is missing and record the manifest.\n';

const reportsOnly = ({ adopt, keep, force }: UpdateRun): boolean => adopt && keep.length === 0 && force.kind === 'off';

function showAdopt(session: Session, proposal: Proposal): void {
  const { io, ports } = session;
  const { lines, match, differs, missing, answer } = adoptReport(proposal, digester(ports.hash));
  for (const note of proposal.notes) io.out(`${note}\n`);
  for (const line of lines) io.out(`${line}\n`);
  io.out(`adopt: ${match} match, ${differs} differs, ${missing} missing; ${answer} to answer\n`);
  io.err(answer > 0 ? ADOPT_UNANSWERED : ADOPT_NOTHING_TO_ANSWER);
}

async function update(args: UpdateRun, session: Session): Promise<ExitCode> {
  const proposal = await propose(args, session);
  if (reportsOnly(args)) {
    showAdopt(session, proposal);
    return 1;
  }
  const counts = show(session, proposal, { check: args.check, command: 'update' });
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
