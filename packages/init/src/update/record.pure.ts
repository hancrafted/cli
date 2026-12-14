import { canonical } from './canonical.pure.ts';
import type { Decision } from './decide.types.ts';
import type { Recorded } from './manifest.types.ts';
import type { Part } from './part.types.ts';
import type { Basis } from './record.types.ts';

const WRITES: ReadonlySet<Decision['do']> = new Set(['create', 'replace']);

const recordRetired = (decision: Decision, base: Recorded | undefined): Recorded | undefined =>
  decision.do === 'conflict' ? base : undefined;

export function record(part: Part, decision: Decision, { base, digest }: Basis): Recorded | undefined {
  const { locator, policy, shipped } = part;
  if (policy === 'union') return undefined;
  if ('retired' in shipped) return recordRetired(decision, base);
  const written: Recorded = { policy, digest: digest(canonical(locator, shipped.text)) };
  if (WRITES.has(decision.do)) return written;
  if (decision.do === 'none') return base?.policy === 'kept' ? base : written;
  return base;
}
