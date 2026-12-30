import type { CloseReason } from '../config/config.types.ts';
import { closedOtherwise, COMPLETED, givesOtherState, overrules, REOPENED } from './found.pure.ts';
import type { Found, Rules, Turn } from './weigh-acts.types.ts';

const wasMovedByIt = ({ before, move }: Turn): boolean =>
  move !== undefined && before.some((earlier) => earlier.move === move);

function closedAsProposed(turn: Turn, closeAs: CloseReason): Found {
  const { change } = turn.act;
  if (wasMovedByIt(turn)) return { weight: 'clears', what: 'was closed again' };
  if (change !== undefined && closeAs === COMPLETED && change.at >= turn.from)
    return { weight: 'doubts', what: `${change.name} closed it after the decision` };
  return { weight: 'confirms', what: `was closed as ${closeAs}` };
}

export const closingRules = (closeAs: CloseReason): Rules => ({
  closed: (turn) => (turn.act.reason === closeAs ? closedAsProposed(turn, closeAs) : closedOtherwise(turn.act)),
  reopened: ({ before }) =>
    before.some(({ kind, reason }) => kind === 'closed' && reason === closeAs) ? overrules('was reopened') : REOPENED,
  labeled: (turn) =>
    givesOtherState(turn) === true && !wasMovedByIt(turn) ? overrules(`got the label ${turn.act.label}`) : undefined,
  unlabeled: () => undefined,
});
