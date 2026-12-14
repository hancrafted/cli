import type { Decision, Force } from './decide.types.ts';
import { decide } from './decide.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Recorded } from './manifest.types.ts';
import type { Part } from './part.types.ts';
import { record } from './record.pure.ts';
import type { Entry, Reconciling } from './reconcile.types.ts';
import type { ForceSpec } from './args.types.ts';

const KEPT: Recorded = { policy: 'kept' };

const LEAVE: Decision = { do: 'leave' };

function forceOf(spec: ForceSpec, part: Part): Force {
  if (spec.kind === 'all') return 'all';
  return spec.kind === 'named' && spec.paths.includes(pathOf(part.locator)) ? 'named' : 'off';
}

const deferred = (part: Part): boolean => part.locator.kind === 'skill';

function baseOf(part: Part, { manifest, keep }: Reconciling): Recorded | undefined {
  const kept = part.policy === 'tool' && !deferred(part) && keep.includes(pathOf(part.locator));
  return kept ? KEPT : manifest.parts[part.key];
}

export function reconcile(inputs: Reconciling): Entry[] {
  const { currents, digest, force } = inputs;
  return inputs.parts.map((part) => {
    const current = currents.get(part.key);
    const base = baseOf(part, inputs);
    if (deferred(part)) return { part, decision: LEAVE, current, recorded: base };
    const decision = decide(part, { current, base, force: forceOf(force, part), digest });
    return { part, decision, current, recorded: record(part, decision, { base, digest }) };
  });
}
