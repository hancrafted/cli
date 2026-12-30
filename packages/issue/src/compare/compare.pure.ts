import type { AgentRun, ScoreResult } from '../score/score.types.ts';
import type { Choice } from '../triage/proposal.types.ts';
import type { Basis, Change, Compared, Comparison, RuleChange } from './compare.types.ts';

const READ_BY: Readonly<Record<Basis, (result: ScoreResult) => string | null>> = {
  config: ({ hashes }) => hashes.config,
  skill: ({ hashes }) => hashes.skill,
  model: ({ model }) => model,
  effort: ({ effort }) => effort,
  agent: ({ agent }) => agent,
  set: ({ hashes }) => hashes.set,
  code: ({ codeAt }) => codeAt,
  hancrafted: ({ hancrafted }) => hancrafted,
};

function sourceProblem(first: ScoreResult, second: ScoreResult): string | undefined {
  if (first.source !== undefined && second.source !== undefined) {
    if (first.source === second.source) return undefined;
    return `the results are of different ticket files: ${first.source} and ${second.source}`;
  }
  if (first.hashes.set === second.hashes.set) return undefined;
  return 'the results are of different sets, and one of them does not name its ticket file';
}

type Proposed = Extract<AgentRun, { kind: 'proposed' }>;

function proposedIn({ results }: ScoreResult, id: string): Proposed | undefined {
  const run = Object.hasOwn(results, id) ? results[id]?.agent : undefined;
  return run?.kind === 'proposed' ? run : undefined;
}

const choicesOf = ({ proposal }: Proposed, field: string): readonly Choice[] =>
  Object.hasOwn(proposal.fields, field) ? (proposal.fields[field] ?? []) : [];

const valuesOf = (choices: readonly Choice[]): readonly string[] => choices.map((choice) => choice.value);

const asSet = (choices: readonly Choice[]): string => JSON.stringify(valuesOf(choices).toSorted());

const reasonsOf = (choices: readonly Choice[]): string => choices.map((choice) => choice.reason).join(' / ');

function changesOf(id: string, first: Proposed, second: Proposed): readonly Change[] {
  const fields = new Set([...Object.keys(first.proposal.fields), ...Object.keys(second.proposal.fields)]);
  return [...fields].flatMap((field) => {
    const [before, after] = [choicesOf(first, field), choicesOf(second, field)];
    if (asSet(before) === asSet(after)) return [];
    const reasons = { fromReason: reasonsOf(before), toReason: reasonsOf(after) };
    return [{ id, field, from: valuesOf(before), to: valuesOf(after), ...reasons }];
  });
}

function ticketsOf(first: ScoreResult, second: ScoreResult) {
  const before = new Set(first.selected);
  const after = new Set(second.selected);
  const both = first.selected.filter((id) => after.has(id));
  const pairs = both.map((id) => ({ id, first: proposedIn(first, id), second: proposedIn(second, id) }));
  const changes = pairs.map((pair) =>
    pair.first === undefined || pair.second === undefined ? undefined : changesOf(pair.id, pair.first, pair.second),
  );
  const failedWhere = (inFirst: boolean, inSecond: boolean) =>
    pairs
      .filter((pair) => (pair.first === undefined) === inFirst && (pair.second === undefined) === inSecond)
      .map((pair) => pair.id);
  return {
    changed: changes.flatMap((each) => each ?? []),
    unchanged: changes.filter((each) => each?.length === 0).length,
    appeared: second.selected.filter((id) => !before.has(id)),
    disappeared: first.selected.filter((id) => !after.has(id)),
    failedInFirst: failedWhere(true, false),
    failedInSecond: failedWhere(false, true),
    failedInBoth: failedWhere(true, true),
  };
}

function rulesBetween(first: ScoreResult, second: ScoreResult): readonly RuleChange[] | 'not stored' {
  if (first.rules === undefined || second.rules === undefined) return 'not stored';
  const [before, after] = [first.rules, second.rules];
  const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...fields].flatMap((field) => {
    const [old, now] = [before[field] ?? [], after[field] ?? []];
    const added = now.filter((rule) => !old.includes(rule));
    const removed = old.filter((rule) => !now.includes(rule));
    return added.length + removed.length === 0 ? [] : [{ field, added, removed }];
  });
}

export function compareResults(first: ScoreResult, second: ScoreResult): Compared {
  const problem = sourceProblem(first, second);
  if (problem !== undefined) return { kind: 'refused', problem };
  const differs = Object.fromEntries(
    Object.entries(READ_BY).map(([basis, read]) => [basis, read(first) !== read(second)]),
  ) as Comparison['differs'];
  const rules = rulesBetween(first, second);
  return { kind: 'compared', comparison: { differs, ...ticketsOf(first, second), rules } };
}
