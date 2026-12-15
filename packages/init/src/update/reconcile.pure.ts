import type { Decision, Force } from './decide.types.ts';
import { decide } from './decide.pure.ts';
import { isDevDependency } from './devdeps.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Recorded } from './manifest.types.ts';
import type { Part } from './part.types.ts';
import { record } from './record.pure.ts';
import type { Entry, Reconciling } from './reconcile.types.ts';
import type { ForceSpec } from './args.types.ts';

const KEPT: Recorded = { policy: 'kept' };

const LEAVE: Decision = { do: 'leave' };

const REPLACE: Decision = { do: 'replace' };

const RESHAPED: Decision = { do: 'conflict', why: 'reshaped' };

const WRITES_BELOW: ReadonlySet<Decision['do']> = new Set(['create', 'replace', 'conflict']);

function forceOf(spec: ForceSpec, part: Part): Force {
  if (spec.kind === 'all') return 'all';
  return spec.kind === 'named' && spec.paths.includes(pathOf(part.locator)) ? 'named' : 'off';
}

const isShipped = (part: Part): boolean => 'text' in part.shipped;

function baseOf(part: Part, { manifest, keep }: Reconciling): Recorded | undefined {
  const kept = part.policy === 'tool' && keep.includes(pathOf(part.locator));
  return kept ? KEPT : manifest.parts[part.key];
}

function decided(part: Part, inputs: Reconciling): Entry {
  const { currents, digest, force } = inputs;
  const current = currents.get(part.key);
  const base = baseOf(part, inputs);
  if (!isShipped(part) && isDevDependency(part)) return { part, decision: LEAVE, current, recorded: undefined };
  const asked = decide(part, { current, base, force: forceOf(force, part), digest });
  const reshaped = inputs.reshaped.get(part.key);
  if (reshaped !== undefined && WRITES_BELOW.has(asked.do)) {
    return { part, decision: RESHAPED, current, recorded: base, reshaped };
  }
  const decision = asked.do === 'leave' && inputs.rewrite.includes(part.key) ? REPLACE : asked;
  return { part, decision, current, recorded: record(part, decision, { base, digest }) };
}

export function reconcile(inputs: Reconciling): Entry[] {
  return inputs.parts.map((part) => decided(part, inputs));
}
