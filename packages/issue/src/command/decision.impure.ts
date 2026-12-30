import { basisOf } from '../record/basis.pure.ts';
import type { Basis, Decision } from '../record/decision.types.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Reading } from '../triage/reading.types.ts';
import { skillsSent } from '../evidence/skills-text.impure.ts';
import type { AgentArgs } from './args.types.ts';
import type { Triage, Writes } from './issue-command.types.ts';

interface Made {
  readonly id: string;
  readonly args: AgentArgs;
  readonly ticket: string;
  readonly startedAt: number;
  readonly writes: Writes;
  readonly reading?: Reading;
  readonly outcome?: Outcome;
}

const UNDECIDED: Outcome = { kind: 'failed', problems: [], refusedConnections: [] };

const answerOf = (
  outcome: Outcome,
): Pick<Decision, 'proposal' | 'finding' | 'refusedConnections' | 'modelAnswered' | 'usage'> => ({
  ...(outcome.kind === 'proposed' ? { proposal: outcome.proposal } : {}),
  ...(outcome.kind === 'proposed' && outcome.finding !== undefined ? { finding: outcome.finding } : {}),
  refusedConnections: outcome.refusedConnections,
  ...(outcome.modelAnswered === undefined ? {} : { modelAnswered: outcome.modelAnswered }),
  ...(outcome.usage === undefined ? {} : { usage: outcome.usage }),
});

export const basisFor = ({ ports, config }: Triage, args: AgentArgs, sent?: Ticket): Basis =>
  basisOf({ ...args, hash: ports.hash, config, skill: skillsSent(ports.assets, config) }, sent);

export function decisionOf(triage: Triage, made: Made): Decision {
  const { ports, config } = triage;
  const { id, args, ticket, startedAt, writes, reading, outcome = UNDECIDED } = made;
  const { kind, reasons, written } = writes;
  const now = ports.clock.now();
  return {
    ...basisFor(triage, args, reading?.sent),
    ...{ id, ticket, kind, reasons, written },
    time: new Date(now).toISOString(),
    write: args.write,
    steps: Object.fromEntries(Object.entries(config.parts).map(([name, part]) => [name, part.step])),
    ...answerOf(outcome),
    leftOutComments: reading?.leftOutComments ?? 0,
    milliseconds: now - startedAt,
  };
}
