import type { Decision, Force } from './decide.types.ts';
import { decide } from './decide.pure.ts';
import { isDevDependency } from './devdeps.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Recorded } from './manifest.types.ts';
import type { Digest, Part } from './part.types.ts';
import { record } from './record.pure.ts';
import { treeOf, withTree } from './tree-record.pure.ts';
import type { Entry, Reconciling } from './reconcile.types.ts';
import type { ForceSpec } from './args.types.ts';

const KEPT: Recorded = { policy: 'kept' };

const LEAVE: Decision = { do: 'leave' };

const REPLACE: Decision = { do: 'replace' };

const EDITED: Decision = { do: 'conflict', why: 'edited' };

function forceOf(spec: ForceSpec, part: Part): Force {
  if (spec.kind === 'all') return 'all';
  return spec.kind === 'named' && spec.paths.includes(pathOf(part.locator)) ? 'named' : 'off';
}

const isSkill = (part: Part): boolean => part.locator.kind === 'skill';

const skillName = ({ locator }: Part): string => (locator.kind === 'skill' ? locator.name : '');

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
  const decision = asked.do === 'leave' && inputs.rewrite.includes(part.key) ? REPLACE : asked;
  return { part, decision, current, recorded: record(part, decision, { base, digest }) };
}

const REPLACING: ReadonlySet<string> = new Set(['create', 'replace']);

export function skillsReplaced(entries: readonly Entry[]): boolean {
  return entries.some(({ part, decision }) => isSkill(part) && isShipped(part) && REPLACING.has(decision.do));
}

export function refreshedSkills(
  entries: readonly Entry[],
  trees: ReadonlyMap<string, Digest | undefined>,
): Set<string> {
  const refreshed = entries.filter(
    ({ part, decision }) =>
      isSkill(part) &&
      isShipped(part) &&
      decision.do !== 'conflict' &&
      (REPLACING.has(decision.do) || trees.get(skillName(part)) === undefined),
  );
  return new Set(refreshed.map(({ part }) => skillName(part)));
}

export const skillInstallDue = (entries: readonly Entry[], trees: ReadonlyMap<string, Digest | undefined>): boolean =>
  refreshedSkills(entries, trees).size > 0;

function atRisk(entry: Entry, replaced: boolean): boolean {
  return (replaced && isShipped(entry.part)) || entry.decision.do === 'delete';
}

function nextTree(entry: Entry, tree: Digest | undefined, baseTree: Digest | undefined): Digest | undefined {
  const refresh = REPLACING.has(entry.decision.do) || tree === undefined;
  return refresh ? tree : (baseTree ?? tree);
}

function editedFolder(entry: Entry, replaced: boolean, inputs: Reconciling): boolean {
  const { part, decision } = entry;
  const tree = inputs.trees.get(skillName(part));
  const baseTree = treeOf(inputs.manifest.parts[part.key]);
  const differs = tree !== undefined && baseTree !== undefined && tree !== baseTree;
  const free = decision.do !== 'conflict' && forceOf(inputs.force, part) === 'off';
  return differs && free && atRisk(entry, replaced);
}

function settled(entry: Entry, replaced: boolean, inputs: Reconciling): Entry {
  const { part, decision } = entry;
  if (editedFolder(entry, replaced, inputs)) {
    return { ...entry, decision: EDITED, recorded: inputs.manifest.parts[part.key] };
  }
  if (decision.do === 'conflict' || entry.recorded?.policy === 'kept') return entry;
  const tree = inputs.trees.get(skillName(part));
  return {
    ...entry,
    recorded: withTree(entry.recorded, nextTree(entry, tree, treeOf(inputs.manifest.parts[part.key]))),
  };
}

export function reconcile(inputs: Reconciling): Entry[] {
  const entries = inputs.parts.map((part) => decided(part, inputs));
  const replaced = skillsReplaced(entries);
  return entries.map((entry) => (isSkill(entry.part) ? settled(entry, replaced, inputs) : entry));
}
