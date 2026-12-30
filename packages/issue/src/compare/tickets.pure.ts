import { caseRunOf } from '../score/agent-run.pure.ts';
import type { AgentRun, Column, ScoreResult } from '../score/score.types.ts';
import type { Choice } from '../triage/proposal.types.ts';
import type { ChangedAnswer, Sameness, Seen, Shift, TicketComparison } from './compare.types.ts';

type Proposed = Extract<AgentRun, { kind: 'proposed' }>;

interface Pair<Run = AgentRun | undefined> {
  readonly id: string;
  readonly first: Run;
  readonly second: Run;
  readonly text: Sameness;
}

type Triaged = Pair<Proposed>;

const isProposed = (run: AgentRun | undefined): run is Proposed => run?.kind === 'proposed';

const isTriaged = (pair: Pair): pair is Triaged => isProposed(pair.first) && isProposed(pair.second);

const choicesOf = ({ proposal }: Proposed, field: string): readonly Choice[] =>
  Object.hasOwn(proposal.fields, field) ? (proposal.fields[field] ?? []) : [];

const valuesOf = (choices: readonly Choice[]): readonly string[] => choices.map((choice) => choice.value);

const asSet = (choices: readonly Choice[]): string => JSON.stringify(valuesOf(choices).toSorted());

const reasonsOf = (choices: readonly Choice[]): string => choices.map((choice) => choice.reason).join(' / ');

function fieldsOf(runs: readonly Proposed[], columns: readonly Column[]): readonly string[] {
  const named = new Set(runs.flatMap(({ proposal }) => Object.keys(proposal.fields)));
  const first = columns.map(({ field }) => field).filter((field) => named.has(field));
  return [...new Set([...first, ...named])];
}

function changesOf({ id, first, second, text }: Triaged, columns: readonly Column[]): readonly ChangedAnswer[] {
  return fieldsOf([first, second], columns).flatMap((field) => {
    const [before, after] = [choicesOf(first, field), choicesOf(second, field)];
    if (asSet(before) === asSet(after)) return [];
    const reasons = { fromReason: reasonsOf(before), toReason: reasonsOf(after) };
    return [{ id, field, from: valuesOf(before), to: valuesOf(after), ...reasons, text }];
  });
}

function seenIn(run: AgentRun | undefined, columns: readonly Column[]): Seen {
  if (run === undefined) return { problem: 'not run' };
  if (!isProposed(run)) return { problem: run.problems.join('; ') };
  const values = fieldsOf([run], columns).map((field) => [field, valuesOf(choicesOf(run, field))] as const);
  return { values: Object.fromEntries(values) };
}

function absentFrom({ leftOut = [], notSelected = [] }: ScoreResult, id: string, name: 'first' | 'second'): Seen {
  if (notSelected.includes(id)) return { absent: 'not run, because --only left it out' };
  return { absent: leftOut.find((each) => each.id === id)?.reason ?? `not in the ${name} result` };
}

function rankOf({ before, after }: Shift, column: Column | undefined): number {
  const seen = [before, after].find((each) => 'values' in each);
  if (column === undefined || seen === undefined) return 0;
  const ranks = (seen.values[column.field] ?? []).map((value) => column.values.indexOf(value));
  return Math.min(column.values.length, ...ranks.filter((rank) => rank >= 0));
}

function textBetween(first: ScoreResult, second: ScoreResult, id: string): Sameness {
  const [before, after] = [first, second].map(({ ticketHashes = {} }) =>
    Object.hasOwn(ticketHashes, id) ? ticketHashes[id] : undefined,
  );
  if (before === undefined || after === undefined) return 'unknown';
  return before === after ? 'same' : 'differs';
}

const isFailed = (result: ScoreResult, id: string): boolean => !isProposed(caseRunOf(result, id)?.agent);

function shiftsBetween(first: ScoreResult, second: ScoreResult, columns: readonly Column[]) {
  const [inFirst, inSecond] = [new Set(first.selected), new Set(second.selected)];
  const both = first.selected.filter((id) => inSecond.has(id));
  const seenBy = (result: ScoreResult, id: string): Seen => seenIn(caseRunOf(result, id)?.agent, columns);
  const shifted = (ids: readonly string[]): readonly Shift[] =>
    ids
      .map((id) => ({
        id,
        before: inFirst.has(id) ? seenBy(first, id) : absentFrom(first, id, 'first'),
        after: inSecond.has(id) ? seenBy(second, id) : absentFrom(second, id, 'second'),
      }))
      .toSorted((left, right) => rankOf(left, columns[0]) - rankOf(right, columns[0]));
  const leftOut = [first, second].flatMap((result) => result.leftOut ?? []).map(({ id }) => id);
  const notSelected = [first, second].flatMap((result) => result.notSelected ?? []);
  return {
    inNeither: [...new Set(notSelected)].filter((id) => !inFirst.has(id) && !inSecond.has(id)),
    leftOut: shifted([...new Set(leftOut)].filter((id) => !inFirst.has(id) && !inSecond.has(id))),
    appeared: shifted(second.selected.filter((id) => !inFirst.has(id))),
    disappeared: shifted(first.selected.filter((id) => !inSecond.has(id))),
    failedInFirst: shifted(both.filter((id) => isFailed(first, id) && !isFailed(second, id))),
    failedInSecond: shifted(both.filter((id) => !isFailed(first, id) && isFailed(second, id))),
    failedInBoth: shifted(both.filter((id) => isFailed(first, id) && isFailed(second, id))),
  };
}

export function ticketsBetween(first: ScoreResult, second: ScoreResult): TicketComparison {
  const columns = first.columns ?? second.columns ?? [];
  const inSecond = new Set(second.selected);
  const pairs = first.selected
    .filter((id) => inSecond.has(id))
    .map((id) => ({
      id,
      first: caseRunOf(first, id)?.agent,
      second: caseRunOf(second, id)?.agent,
      text: textBetween(first, second, id),
    }));
  const changes = pairs.filter(isTriaged).map((pair) => changesOf(pair, columns));
  return {
    otherText: pairs.filter(({ text }) => text === 'differs').map(({ id }) => id),
    changed: changes.flat(),
    unchanged: changes.filter((each) => each.length === 0).length,
    ...shiftsBetween(first, second, columns),
  };
}
