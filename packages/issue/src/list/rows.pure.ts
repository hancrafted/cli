import type { TriageConfig } from '../config/config.types.ts';
import type { AgentRun } from '../score/score.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { Listed, ListRow } from './list.types.ts';

export const BY_HAND = 'decide by hand';

const NOT_RUN = 'not run: 3 runs failed in a row';

const choicesOf = (proposal: Proposal, name: string | undefined) => proposal.fields[name ?? ''] ?? [];

function nextOf(proposal: Proposal, { fields, list = [] }: TriageConfig): string {
  const next = list
    .flatMap((name) => choicesOf(proposal, name).map(({ value }) => fields[name]?.values[value]?.next))
    .find((each) => each !== undefined);
  return next ?? BY_HAND;
}

function proposedRow({ id, title }: Listed, proposal: Proposal, config: TriageConfig): ListRow {
  const list = config.list ?? [];
  const values = Object.fromEntries(
    list.map((name) => [name, choicesOf(proposal, name).map((choice) => choice.value)]),
  );
  const first = choicesOf(proposal, list[0]);
  return {
    id,
    title,
    values,
    reason: first.map((choice) => choice.reason).join(' / '),
    quote: first.map((choice) => choice.quote).join(' / '),
    next: nextOf(proposal, config),
  };
}

function rowOf(listed: Listed, run: AgentRun | undefined, config: TriageConfig): ListRow {
  if (run?.kind === 'proposed') return proposedRow(listed, run.proposal, config);
  return { id: listed.id, title: listed.title, problem: run?.problems.join('; ') ?? NOT_RUN };
}

const orderOf = ({ fields, list = [] }: TriageConfig): readonly string[] =>
  Object.keys(fields[list[0] ?? '']?.values ?? {});

function rankOf(row: ListRow, config: TriageConfig): number {
  if ('problem' in row) return -1;
  const order = orderOf(config);
  const named = row.values[config.list?.[0] ?? ''] ?? [];
  return Math.min(order.length, ...named.map((value) => order.indexOf(value)).filter((index) => index >= 0));
}

export const rowsOf = (
  listed: readonly Listed[],
  runs: ReadonlyMap<string, AgentRun>,
  config: TriageConfig,
): readonly ListRow[] =>
  listed
    .map((each) => rowOf(each, runs.get(each.id), config))
    .toSorted((left, right) => rankOf(left, config) - rankOf(right, config));
