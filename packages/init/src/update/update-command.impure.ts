import type { Outcome } from '@hancrafted/kernel';

import { Interrupted, messageOf, OUTCOME_ON_SIGNAL } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import { assertOwnConfig } from '../config/config-edits.pure.ts';
import { HarnessStop } from '../detect/guard.pure.ts';
import { adoptReport } from './adopt.pure.ts';
import type { UpdateRun } from './args.types.ts';
import { digester } from './digest.pure.ts';
import { show } from './print-report.impure.ts';
import type { Proposal } from './proposal.types.ts';
import { propose } from './propose.impure.ts';
import type { Counts } from './report.types.ts';
import { UpdateStop } from './update-stop.pure.ts';
import { retryLabels, writeAll } from './write-all.impure.ts';

const REFUSED = 'update: nothing was changed. Resolve each conflict, or run update --force to take them.\n';

const REFUSED_FOLDERS =
  'update: nothing was changed. Resolve each conflict as its line says; a bare --force takes only file conflicts, a skill folder needs the --force=<folder> its line names.\n';

const REFUSED_RESHAPED =
  'update: nothing was changed. Resolve each conflict as its line says; no --force takes a value of another type or a file that is not JSON. Edit it back first; --keep=<path> holds every tool part of the whole file from then on.\n';

function refusalOf({ entries, folders }: Proposal): string {
  if (entries.some(({ reshaped }) => reshaped !== undefined)) return REFUSED_RESHAPED;
  return folders.length > 0 ? REFUSED_FOLDERS : REFUSED;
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

async function update(args: UpdateRun, session: Session): Promise<Outcome> {
  assertOwnConfig(session.config, session.cwd);
  const proposal = await propose(args, session);
  if (reportsOnly(args)) {
    showAdopt(session, proposal);
    return 'answeredNo';
  }
  const counts = show(session, proposal, { check: args.check, command: 'update' });
  if (args.check) return drifted(counts) ? 'answeredNo' : 'succeeded';
  if (counts.conflicts > 0) {
    session.io.err(refusalOf(proposal));
    return 'answeredNo';
  }
  if (drifted(counts)) await writeAll(proposal, session);
  else if (proposal.labelsStatus === 'retry') await retryLabels(proposal, session);
  return 'succeeded';
}

export async function runUpdate(args: UpdateRun, session: Session): Promise<Outcome> {
  try {
    return await update(args, session);
  } catch (error) {
    if (error instanceof UpdateStop) {
      session.io.err(`${error.message}\n`);
      return 'invalidCall';
    }
    if (error instanceof HarnessStop) {
      session.io.err(`${error.message}\n`);
      return 'answeredNo';
    }
    session.io.err(`update: ${messageOf(error)}\n`);
    return error instanceof Interrupted ? OUTCOME_ON_SIGNAL[error.signal] : 'environmentFailed';
  }
}
