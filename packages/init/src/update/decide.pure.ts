import { canonical } from './canonical.pure.ts';
import type { Decision, Observed, Provenance } from './decide.types.ts';
import type { Part, Policy } from './part.types.ts';

const NONE: Decision = { do: 'none' };
const CREATE: Decision = { do: 'create' };
const REPLACE: Decision = { do: 'replace' };
const DELETE: Decision = { do: 'delete' };
const LEAVE: Decision = { do: 'leave' };
const OFFER: Decision = { do: 'offer' };

function provenance({ current, base, digest }: Observed): Provenance {
  if (current === undefined) return 'absent';
  if (base === undefined || base.policy === 'kept') return 'unknown';
  return base.digest === digest(current) ? 'ours' : 'theirs';
}

const writing = (current: string | undefined): Decision => (current === undefined ? CREATE : REPLACE);

function decideTool(observed: Observed, write: Decision): Decision {
  const { base, force } = observed;
  const origin = provenance(observed);
  if (origin === 'ours' || force !== 'off') return write;
  if (origin === 'absent') return base === undefined ? write : { do: 'conflict', why: 'deleted' };
  return { do: 'conflict', why: origin === 'theirs' ? 'edited' : 'unknown' };
}

function decideSeed(observed: Observed): Decision {
  const { base, force } = observed;
  const origin = provenance(observed);
  if (origin === 'absent') return base === undefined ? CREATE : LEAVE;
  if (origin !== 'ours') return LEAVE;
  return force === 'off' ? OFFER : REPLACE;
}

function decideUnion({ current, base, force }: Observed): Decision {
  if (current !== undefined) return LEAVE;
  return base === undefined || force === 'named' ? CREATE : LEAVE;
}

const decideKept = ({ current, force }: Observed): Decision => (force === 'named' ? writing(current) : LEAVE);

const SHIPPED_DECIDERS: Record<Policy, (observed: Observed) => Decision> = {
  tool: (observed) => decideTool(observed, writing(observed.current)),
  seed: decideSeed,
  union: decideUnion,
};

function decideRetired(policy: Policy, observed: Observed): Decision {
  if (policy !== 'tool' || observed.base?.policy === 'kept') return LEAVE;
  if (observed.current === undefined) return NONE;
  return decideTool(observed, DELETE);
}

const sameAsShipped = (part: Part, shipped: string, { current, digest }: Observed): boolean =>
  current !== undefined && digest(canonical(part.locator, shipped)) === digest(current);

export function decide(part: Part, observed: Observed): Decision {
  if ('retired' in part.shipped) return decideRetired(part.policy, observed);
  if (sameAsShipped(part, part.shipped.text, observed)) return NONE;
  if (observed.base?.policy === 'kept') return decideKept(observed);
  return SHIPPED_DECIDERS[part.policy](observed);
}
