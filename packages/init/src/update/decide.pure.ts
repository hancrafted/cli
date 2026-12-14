import type { Decision, Observed, Provenance } from './decide.types.ts';
import { digest } from './digest.pure.ts';
import type { Recorded } from './manifest.types.ts';
import type { Part, Policy } from './part.types.ts';

const NONE: Decision = { do: 'none' };
const CREATE: Decision = { do: 'create' };
const REPLACE: Decision = { do: 'replace' };
const DELETE: Decision = { do: 'delete' };
const LEAVE: Decision = { do: 'leave' };
const OFFER: Decision = { do: 'offer' };

function provenance(current: string | undefined, base: Recorded | undefined): Provenance {
  if (current === undefined) return 'absent';
  if (base === undefined || base.policy === 'kept') return 'unknown';
  return base.digest === digest(current) ? 'ours' : 'theirs';
}

const writing = (current: string | undefined): Decision => (current === undefined ? CREATE : REPLACE);

function decideTool({ current, base, force }: Observed, write: Decision): Decision {
  const origin = provenance(current, base);
  if (origin === 'ours' || force !== 'off') return write;
  if (origin === 'absent') return base === undefined ? write : { do: 'conflict', why: 'deleted' };
  return { do: 'conflict', why: origin === 'theirs' ? 'edited' : 'unknown' };
}

function decideSeed({ current, base, force }: Observed): Decision {
  const origin = provenance(current, base);
  if (origin === 'absent') return base === undefined ? CREATE : LEAVE;
  if (origin !== 'ours') return LEAVE;
  return force === 'off' ? OFFER : REPLACE;
}

const decideUnion = ({ current }: Observed): Decision => (current === undefined ? CREATE : LEAVE);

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

const sameAsShipped = (shipped: string, current: string | undefined): boolean =>
  current !== undefined && digest(shipped) === digest(current);

export function decide(part: Part, observed: Observed): Decision {
  if ('retired' in part.shipped) return decideRetired(part.policy, observed);
  if (sameAsShipped(part.shipped.text, observed.current)) return NONE;
  if (observed.base?.policy === 'kept') return decideKept(observed);
  return SHIPPED_DECIDERS[part.policy](observed);
}
