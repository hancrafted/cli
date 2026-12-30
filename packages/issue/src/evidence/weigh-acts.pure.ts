import { closingRules } from './closing-rules.pure.ts';
import { labelRules } from './label-rules.pure.ts';
import { stateLabel } from './landing.pure.ts';
import type { Act, Weighed } from './move.types.ts';
import type { Found, MoveQuestion, Rules, Turn } from './weigh-acts.types.ts';

const NOBODY_KNOWN: Found = { weight: 'doubts', what: 'nobody can tell whether triage made the move' };

const wasMovedAgain = ({ before, move }: Turn): boolean =>
  before.some((earlier) => earlier.move !== undefined && earlier.move !== move);

function foundIn(rules: Rules, turn: Turn): Found | undefined {
  const { act } = turn;
  if (act.doneBy === 'triage') return undefined;
  if (act.doneBy === 'unclear') return NOBODY_KNOWN;
  const found = rules[act.kind](turn);
  return found?.weight !== 'overrules' && wasMovedAgain(turn) ? undefined : found;
}

export function weighActs(question: MoveQuestion, acts: readonly Act[]): readonly Weighed[] {
  const { config, to } = question;
  const closeAs = config.states[to]?.closeAs;
  const rules = closeAs === undefined ? labelRules(stateLabel(config, to)) : closingRules(closeAs);
  return acts.flatMap((act, index) => {
    const found = foundIn(rules, { ...question, act, before: acts.slice(0, index) });
    return found === undefined ? [] : [{ ...found, at: act.at }];
  });
}
