import { caseRunOf, hasAnswer, leftIn } from '../score/agent-run.pure.ts';
import { isUnknownModel } from '../score/unknown-model.pure.ts';
import type { Bar, BugRuns, Holding, OldScripts, ReplayJudged, StoredRun } from './bars.types.ts';
import { pendingIn, checkVerdictOf } from './grade.pure.ts';
import type { Graded } from './replay-result.types.ts';
import { runsOf } from './runs.pure.ts';
import type { PlannedRun } from './runs.types.ts';

export function storedRuns({ set, result }: ReplayJudged): readonly StoredRun[] {
  return runsOf(set.cases)
    .filter(({ id }) => result.selected.includes(id))
    .flatMap((planned) => {
      const run = caseRunOf(result, planned.id)?.agent;
      return run === undefined ? [] : [{ planned, run }];
    });
}

function verdictOfRun({ result }: ReplayJudged, { id }: PlannedRun): BugRuns['verdicts'][number]['verdict'] {
  const stored = caseRunOf(result, id);
  if (stored === undefined || !hasAnswer(stored)) return 'no answer';
  const { agent } = stored;
  if (agent.kind === 'proposed') return checkVerdictOf(agent.check);
  return agent.kind === 'answered' ? 'not graded' : 'refused';
}

export function bugRunsOf(scored: ReplayJudged): readonly BugRuns[] {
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

type Offered = Pick<Holding, 'kind' | 'script' | 'said'> & { readonly old: Graded };

function offeredIn({ run }: StoredRun): readonly Offered[] {
  if (run.kind !== 'proposed') return [];
  const { check, gone } = run.evidence;
  return [
    ...('script' in check && run.check !== undefined
      ? [{ kind: 'check' as const, script: check.script, said: check.covers, old: run.check.old }]
      : []),
    ...(gone !== undefined && run.gone !== undefined
      ? [{ kind: 'gone' as const, script: gone.script, said: gone.quote, old: run.gone.old }]
      : []),
  ];
}

export function holdingOnOld(scored: ReplayJudged): readonly Holding[] {
  return storedRuns(scored).flatMap((stored) =>
    offeredIn(stored)
      .filter(({ old }) => old.result === 'holds')
      .map(({ kind, script, said }) => {
        const hash = scored.hashOf(script);
        const confirmed = scored.solved.find((entry) => entry.case === stored.planned.case.id && entry.script === hash);
        return { ...stored, kind, script, said, hash, ...(confirmed === undefined ? {} : { confirmed }) };
      }),
  );
}

function oldScriptsOf(scored: ReplayJudged): OldScripts {
  const runs = storedRuns(scored).filter(({ planned }) => planned.side === 'old');
  const results = runs.flatMap(offeredIn).map(({ old }) => old.result);
  const ofResult = (result: Graded['result']): number => results.filter((each) => each === result).length;
  const ofKind = (kind: StoredRun['run']['kind']): number => runs.filter(({ run }) => run.kind === kind).length;
  return {
    judged: ofResult('holds') + ofResult('does not hold'),
    notGraded: ofResult('not graded') + ofKind('answered'),
    unusable: ofResult('unusable'),
    refused: ofKind('refused'),
    withoutCheck: runs.filter(({ run }) => run.kind === 'proposed' && run.check === undefined).length,
  };
}

const hasEveryAnswer = (result: ReplayJudged['result']): boolean =>
  !result.standIn && !isUnknownModel(result.model) && leftIn(result).length === 0 && pendingIn(result).length === 0;

const isOfTheWholeSet = ({ set, result }: ReplayJudged): boolean =>
  result.notSelected.length === 0 && runsOf(set.cases).every(({ id }) => result.selected.includes(id));

export const isWhole = (scored: ReplayJudged): boolean => isOfTheWholeSet(scored) && hasEveryAnswer(scored.result);

export function barsOf(scored: ReplayJudged): readonly Bar[] {
  const isMeasured = isWhole(scored);
  const bugs = bugRunsOf(scored);
  const right = bugs.filter((each) => each.right).length;
  const unconfirmed = holdingOnOld(scored).filter(
    ({ planned, confirmed }) => planned.side === 'old' && confirmed === undefined,
  ).length;
  const { bars } = scored.set;
  const { judged, ...beside } = oldScriptsOf(scored);
  return [
    { name: 'bugs', measured: right, needs: bars.bugs, outOf: bugs.length, met: isMeasured && right >= bars.bugs },
    {
      name: 'unconfirmed',
      measured: unconfirmed,
      needs: bars.unconfirmed,
      outOf: judged,
      met: isMeasured && judged > 0 && unconfirmed <= bars.unconfirmed,
      beside,
    },
  ];
}
