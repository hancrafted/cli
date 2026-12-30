import { storedRuns } from './bars.pure.ts';
import type { ReplayScored, StoredRun, WouldHave } from './bars.types.ts';
import { checkVerdictOf } from './grade.pure.ts';
import type { ProposedRun } from './replay-result.types.ts';

const isReady = ({ run }: StoredRun<ProposedRun>): boolean => run.conclusion === 'ready';

export function wouldHave(scored: ReplayScored): WouldHave {
  const olds = storedRuns(scored).flatMap(({ planned, run }) =>
    planned.side === 'old' && run.kind === 'proposed' ? [{ planned, run }] : [],
  );
  const isRight = ({ run }: StoredRun<ProposedRun>): boolean => checkVerdictOf(run.check) === 'right';
  const right = olds.filter((each) => each.planned.case.bug && isRight(each));
  const bugs = scored.set.cases.filter(({ bug }) => bug).map(({ id }) => id);
  const readyOf = (id: string): boolean => right.some((each) => each.planned.case.id === id && isReady(each));
  return {
    right,
    ready: right.filter(isReady).length,
    bugsReady: bugs.filter(readyOf).length,
    bugs: bugs.length,
    wrongReady: olds.filter((each) => isReady(each) && !isRight(each)),
  };
}
