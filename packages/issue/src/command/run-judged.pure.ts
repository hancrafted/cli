import type { Basis } from '../record/decision.types.ts';
import type { SummaryArgs, TriageAgent } from './args.types.ts';

interface Run {
  readonly agent: string;
  readonly model?: string;
  readonly effort?: string;
}

type Asked = Pick<SummaryArgs, 'agent' | 'model' | 'effort'>;

const DEFAULT_AGENT: TriageAgent = 'copilot';

const asRecorded = (newest: Basis | undefined): Run => ({
  agent: newest?.agent ?? DEFAULT_AGENT,
  model: newest?.model ?? undefined,
  effort: newest?.effort ?? undefined,
});

export function runJudged({ agent, model, effort }: Asked, newest: Basis | undefined): Run {
  const isNamed = [agent, model, effort].some((each) => each !== undefined);
  return isNamed ? { agent: agent ?? DEFAULT_AGENT, model, effort } : asRecorded(newest);
}
