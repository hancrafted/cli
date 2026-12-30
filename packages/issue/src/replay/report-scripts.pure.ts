import type { MachineNames } from '@hancrafted/kernel';
import { codeSpan } from '../triage/safe-text.pure.ts';
import { storedRuns } from './bars.pure.ts';
import type { ReplayScored, StoredRun } from './bars.types.ts';
import { pendingIn, checkVerdictOf } from './grade.pure.ts';
import { linkOf, resultLines, scriptLines } from './report-blocks.pure.ts';
import type { Graded, ProposedRun, CheckVerdict } from './replay-result.types.ts';

const proposedIn = (scored: ReplayScored): readonly StoredRun<ProposedRun>[] =>
  storedRuns(scored).flatMap(({ planned, run }) => (run.kind === 'proposed' ? [{ planned, run }] : []));

function checkLines(
  stored: StoredRun<ProposedRun>,
  names: MachineNames,
  isShown: (verdict: CheckVerdict) => boolean,
): readonly string[] {
  const { check, evidence } = stored.run;
  const verdict = checkVerdictOf(check);
  if (check === undefined || !('script' in evidence.check) || !isShown(verdict)) return [];
  const { script, covers } = evidence.check;
  return [
    ...scriptLines(script, `${linkOf(stored)}: ${verdict}. Covers ${codeSpan(covers)}.`, names),
    ...resultLines('old', check.old, names),
    ...resultLines('new', check.new, names),
    '',
  ];
}

export const wrongLines = (scored: ReplayScored): readonly string[] =>
  proposedIn(scored).flatMap((stored) =>
    checkLines(stored, scored.names, (verdict) => verdict !== 'right' && verdict !== 'not graded'),
  );

const hasNoResult = (side: Graded | undefined): boolean => side?.result === 'unusable' || side?.result === 'not graded';

function goneLines(stored: StoredRun<ProposedRun>, names: MachineNames): readonly string[] {
  const { gone, evidence } = stored.run;
  if (gone === undefined || evidence.gone === undefined) return [];
  if (!hasNoResult(gone.old) && !hasNoResult(gone.new)) return [];
  const { script, quote } = evidence.gone;
  return [
    ...scriptLines(script, `${linkOf(stored)}: the gone script, which quotes ${codeSpan(quote)}.`, names),
    ...resultLines('old', gone.old, names),
    ...(gone.new === undefined ? [] : resultLines('new', gone.new, names)),
    '',
  ];
}

export const goneWithoutResult = (scored: ReplayScored): readonly string[] =>
  proposedIn(scored).flatMap((stored) => goneLines(stored, scored.names));

export function notGradedLines(scored: ReplayScored): readonly string[] {
  const count = pendingIn(scored.result).length;
  if (count === 0) return [];
  const answered = storedRuns(scored).flatMap((stored) =>
    stored.run.kind === 'answered'
      ? [`- ${linkOf(stored)}: the answer is not judged: ${codeSpan((stored.run.problems ?? ['not yet']).join('; '))}`]
      : [],
  );
  return [
    `${count} of the stored answers are not graded. --continue grades them without an agent.`,
    '',
    ...answered,
    ...(answered.length === 0 ? [] : ['']),
    ...proposedIn(scored).flatMap((stored) => checkLines(stored, scored.names, (verdict) => verdict === 'not graded')),
  ];
}

export function newCodeLines(scored: ReplayScored): readonly string[] {
  const written = proposedIn(scored)
    .filter(({ planned, run }) => planned.side === 'new' && run.check !== undefined)
    .map(({ run }) => checkVerdictOf(run.check));
  const green = written.filter((verdict) => verdict === 'right').length;
  const open = written.filter((verdict) => verdict === 'not graded').length;
  const line = `Of ${written.length} checks written on the new code, ${green} are green there and red on the old code.`;
  return [open === 0 ? line : `${line} ${open} are not graded.`];
}
