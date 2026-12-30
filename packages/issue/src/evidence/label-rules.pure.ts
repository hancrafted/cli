import { hasLabel } from '../triage/field-labels.pure.ts';
import { closedOtherwise, COMPLETED, givesOtherState, overrules, REOPENED } from './found.pure.ts';
import type { Act } from './move.types.ts';
import type { Found, Rules, Turn } from './weigh-acts.types.ts';

const isClosed = (before: readonly Act[]): boolean =>
  before.findLast(({ kind }) => kind === 'closed' || kind === 'reopened')?.kind === 'closed';

export function labelRules(target: string): Rules {
  const isTarget = ({ label = '' }: Act): boolean => hasLabel([target], label);
  const isLabelled = ({ before }: Turn): boolean => before.findLast(isTarget)?.kind === 'labeled';
  const wasLabelled = ({ before }: Turn): boolean => before.some((act) => act.kind === 'labeled' && isTarget(act));
  const gotOtherState = (turn: Turn): Found | undefined => {
    const other = givesOtherState(turn);
    const isMoved = !isClosed(turn.before) && (other === true || (other === 'waiting' && wasLabelled(turn)));
    return isMoved ? overrules(`got the label ${turn.act.label}`) : undefined;
  };
  return {
    closed(turn) {
      if (turn.act.reason !== COMPLETED) return closedOtherwise(turn.act);
      if (!isLabelled(turn)) return overrules(`was closed without the label ${target}`);
      return { weight: 'confirms while closed', what: 'was built' };
    },
    reopened: () => REOPENED,
    labeled: (turn) =>
      isTarget(turn.act) ? { weight: 'confirms', what: `got the label ${target}` } : gotOtherState(turn),
    unlabeled: (turn) =>
      isTarget(turn.act) && isLabelled(turn) && !isClosed(turn.before)
        ? overrules(`lost the label ${target}`)
        : undefined,
  };
}
