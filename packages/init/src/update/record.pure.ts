import { canonical } from './canonical.pure.ts';
import type { Decision } from './decide.types.ts';
import type { Recorded } from './manifest.types.ts';
import type { Digest, Locator, Part, Policy } from './part.types.ts';
import type { Basis } from './record.types.ts';

const WRITES: ReadonlySet<Decision['do']> = new Set(['create', 'replace']);

const recordRetired = (decision: Decision, base: Recorded | undefined): Recorded | undefined =>
  decision.do === 'conflict' ? base : undefined;

export function written(locator: Locator, policy: Policy, digest: Digest): Recorded {
  return locator.kind === 'block' ? { policy, digest, comment: locator.comment } : { policy, digest };
}

const recordsShipped = ({ policy }: Part, decision: Decision, base: Recorded | undefined): boolean =>
  WRITES.has(decision.do) || (policy === 'union' && base === undefined);

export function record(part: Part, decision: Decision, { base, digest }: Basis): Recorded | undefined {
  const { locator, policy, shipped } = part;
  if ('retired' in shipped) return recordRetired(decision, base);
  const wrote = written(locator, policy, digest(canonical(locator, shipped.text)));
  if (recordsShipped(part, decision, base)) return wrote;
  if (decision.do === 'none') return base?.policy === 'kept' ? base : wrote;
  return base;
}
