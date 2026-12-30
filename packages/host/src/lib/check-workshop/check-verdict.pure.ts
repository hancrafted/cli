import type { CheckReport, CheckRun } from '@hancrafted/kernel';

export const NO_TIME_LEFT = 'no time left';

export const CLOSED = 'this prepared copy is closed';

const NOT_TWICE = 'the script did not run twice';

function flawsOf(run: CheckRun): string[] {
  return [
    ...(run.timedOut ? ['did not end within its time limit'] : []),
    ...(run.exitCode === null && !run.timedOut ? ['was ended by a signal'] : []),
    ...(run.refusals.length > 0 ? [`tried something forbidden: ${run.refusals.join('; ')}`] : []),
  ];
}

export const spoils = (run: CheckRun): boolean => flawsOf(run).length > 0;

const flawsIn = (runs: readonly CheckRun[]): string[] =>
  runs.flatMap((run, index) => flawsOf(run).map((flaw) => `run ${index + 1} ${flaw}`));

const isTwice = (runs: readonly CheckRun[]): runs is readonly [CheckRun, CheckRun] => runs.length === 2;

export function reportOf(runs: readonly CheckRun[], unseen?: string): CheckReport {
  const unusable = (...reasons: [string, ...string[]]): CheckReport => ({ verdict: 'unusable', runs, reasons });
  const [flaw, ...flaws] = [...flawsIn(runs), ...(unseen === undefined ? [] : [unseen])];
  if (flaw !== undefined) return unusable(flaw, ...flaws);
  if (!isTwice(runs)) return unusable(NOT_TWICE);
  const [{ exitCode }, second] = runs;
  if (exitCode !== null && exitCode === second.exitCode) return { verdict: 'trusted', exitCode, runs, reasons: [] };
  return unusable(`the two runs ended with different codes, ${exitCode} and ${second.exitCode}`);
}
