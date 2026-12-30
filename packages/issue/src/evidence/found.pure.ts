import { hasLabel } from '../triage/field-labels.pure.ts';
import { otherStatesOn, stateLabel } from './landing.pure.ts';
import type { Act } from './move.types.ts';
import type { Found, Turn } from './weigh-acts.types.ts';

export const COMPLETED = 'completed';

const NOT_PLANNED = 'not planned';

export const REOPENED: Found = { weight: 'clears', what: 'was reopened' };

export const overrules = (what: string): Found => ({ weight: 'overrules', what });

export const closedOtherwise = ({ reason = '' }: Act): Found =>
  reason === COMPLETED || reason === NOT_PLANNED
    ? overrules(`was closed as ${reason}`)
    : { weight: 'doubts', what: `it was closed as ${reason}` };

export const givesOtherState = ({ config, to, act: { label = '' } }: Turn): 'waiting' | boolean => {
  if (otherStatesOn(config, to, [label]).length === 0) return false;
  return hasLabel([stateLabel(config, config.waiting)], label) ? 'waiting' : true;
};
