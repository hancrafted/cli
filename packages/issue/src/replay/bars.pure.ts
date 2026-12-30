import { caseRunOf, hasAnswer, leftIn } from '../score/agent-run.pure.ts';
import { verdictOf } from './grade.pure.ts';
import type { Bar, BugRuns, Holding, ReplayScored, StoredRun } from './bars.types.ts';
import { runsOf } from './runs.pure.ts';
import type { PlannedRun } from './runs.types.ts';

export function storedRuns({ set, result }: ReplayScored): readonly StoredRun[] {
  return runsOf(set.cases)
    .filter(({ id }) => result.selected.includes(id))
    .flatMap((planned) => {
      const run = caseRunOf(result, planned.id)?.agent;
      return run === undefined ? [] : [{ planned, run }];
    });
}

function verdictOfRun({ result }: ReplayScored, { id }: PlannedRun): BugRuns['verdicts'][number]['verdict'] {
  const stored = caseRunOf(result, id);
  if (stored === undefined || !hasAnswer(stored)) return 'no answer';
  return stored.agent.kind === 'refused' ? 'refused' : verdictOf(stored.agent.check);
}

export function bugRunsOf(scored: ReplayScored): readonly BugRuns[] {
  const olds = runsOf(scored.set.cases.filter(({ bug }) => bug)).filter(({ side }) => side === 'old');
  return scored.set.cases
    .filter(({ bug }) => bug)
    .map((each) => {
      const verdicts = olds
        .filter((planned) => planned.case.id === each.id)
        .map((planned) => ({
          turn: planned.id.slice(planned.id.indexOf('/') + 1),
          verdict: verdictOfRun(scored, planned),
        }));
      return { case: each, verdicts, right: verdicts.every(({ verdict }) => verdict === 'right') };
    });
}

export function holdingOnOld(scored: ReplayScored): readonly Holding[] {
  return storedRuns(scored).flatMap(({ planned, run }) => {
    const confirmed = scored.solved.find((entry) => entry.case === planned.case.id);
    const of = (kind: Holding['kind']) => ({ planned, run, kind, ...(confirmed === undefined ? {} : { confirmed }) });
    return [
      ...(run.check?.old.result === 'holds' ? [of('check')] : []),
      ...(run.gone?.old.result === 'holds' ? [of('gone')] : []),
    ];
  });
}

const isJudged = ({ result }: ReplayScored): boolean =>
  !result.standIn && result.model !== null && result.notSelected.length === 0 && leftIn(result).length === 0;

export function barsOf(scored: ReplayScored): readonly Bar[] {
  const judged = isJudged(scored);
  const bugs = bugRunsOf(scored);
  const right = bugs.filter((each) => each.right).length;
  const unconfirmed = holdingOnOld(scored).filter(
    ({ planned, confirmed }) => planned.side === 'old' && confirmed === undefined,
  ).length;
  const { bars } = scored.set;
  const seen = storedRuns(scored).filter(({ planned }) => planned.side === 'old').length;
  return [
    { name: 'bugs', measured: right, needs: bars.bugs, outOf: bugs.length, met: judged && right >= bars.bugs },
    {
      name: 'unconfirmed',
      measured: unconfirmed,
      needs: bars.unconfirmed,
      outOf: seen,
      met: judged && unconfirmed <= bars.unconfirmed,
    },
  ];
}
