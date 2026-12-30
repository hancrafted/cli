import { say, store } from '../command/score-measure.impure.ts';
import { hasAnswer, leftIn } from '../score/agent-run.pure.ts';
import type { CaseRun } from '../score/score.types.ts';
import type { ChecksBoard, ChecksPlan, ChecksRequest } from './checks-command.types.ts';
import { pendingIn } from './grade.pure.ts';
import { publicRun } from './public-text.pure.ts';
import type { ReplayResult, ReplayRun } from './replay-result.types.ts';

const OUTCOMES: Readonly<Record<ReplayRun['kind'], string>> = {
  answered: 'answered, and the answer is not judged yet',
  proposed: 'answered',
  refused: 'gave an answer that was refused',
  'run-failed': 'has no answer, the run itself failed',
  'not-started': 'has no answer, no agent was started',
};

type Kept = CaseRun<ReplayRun>;

const attemptsIn = (kept: Kept | undefined): readonly ReplayRun[] =>
  kept === undefined ? [] : [...(kept.earlier ?? []), kept.agent].filter(({ kind }) => kind !== 'not-started');

export function checksBoard(request: ChecksRequest, { result: started, file }: ChecksPlan): ChecksBoard {
  const names = request.ports.machine.names();
  const results = new Map<string, Kept>(Object.entries(started.results));
  const before = new Map(results);
  const now = (): ReplayResult => {
    const result = { ...started, results: Object.fromEntries(results) };
    return { ...result, complete: leftIn(result).length === 0 && pendingIn(result).length === 0 };
  };
  const put = (id: string, kept: Kept): void => {
    results.set(id, kept);
    store(request, file, now());
  };
  return {
    now,
    write: (): void => store(request, file, now()),
    asked(id: string, run: ReplayRun): void {
      const earlier = attemptsIn(before.get(id));
      put(id, { agent: publicRun(run, names), ...(earlier.length === 0 ? {} : { earlier }) });
    },
    graded: (id: string, run: ReplayRun): void => put(id, { ...results.get(id), agent: publicRun(run, names) }),
  };
}

export function tellRun(request: ChecksRequest, { selected, results }: ReplayResult, id: string): void {
  const answered = selected.filter((each) => hasAnswer(results[each])).length;
  const waiting = pendingIn({ selected, results }).length;
  const outcome = OUTCOMES[results[id]?.agent.kind ?? 'not-started'];
  say(request, `${id} ${outcome} (${answered} of ${selected.length} have an answer, ${waiting} not graded)`);
}
