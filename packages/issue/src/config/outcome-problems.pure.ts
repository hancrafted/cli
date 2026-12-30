import { entriesOf, valueAt } from './shape.pure.ts';
import { transitionsAt } from './transitions.pure.ts';

export const CONCLUSIONS = ['solved', 'gone', 'ready', 'otherwise'] as const;

interface Guarded {
  readonly path: string;
  readonly to: string;
  readonly guard: string;
}

const isConclusion = (guard: unknown): guard is string => CONCLUSIONS.some((each) => each === guard);

const guardedAt = (document: unknown, state: string): readonly Guarded[] =>
  transitionsAt(document, state).flatMap((transition, index) => {
    const to = valueAt(transition, 'to');
    const guard = valueAt(transition, 'guard');
    const path = `states.${state}.transitions[${index}]`;
    return isConclusion(guard) && typeof to === 'string' ? [{ path, to, guard }] : [];
  });

const misplacedProblems = (document: unknown, waiting: unknown): readonly string[] =>
  entriesOf(valueAt(document, 'states'))
    .filter(([name]) => name !== waiting)
    .flatMap(([name]) => guardedAt(document, name))
    .map(({ path }) => `${path}.guard: only a transition of the waiting state takes a guard`);

const CLOSING: readonly string[] = ['solved', 'gone'];

function closeAsProblems(document: unknown, guarded: readonly Guarded[]): readonly string[] {
  return guarded.flatMap(({ to, guard }) => {
    const state = valueAt(valueAt(document, 'states'), to);
    if (state === undefined) return [];
    const closing = valueAt(state, 'closeAs') !== undefined;
    if (closing === CLOSING.includes(guard)) return [];
    const needed = closing ? 'closes no ticket' : 'closes the ticket, so it needs closeAs';
    return [`states.${to}.closeAs: a state that a transition with guard: ${guard} leads to ${needed}`];
  });
}

function bugProblems(document: unknown, guarded: readonly Guarded[]): readonly string[] {
  const values = valueAt(valueAt(valueAt(document, 'fields'), 'type'), 'values');
  if (valueAt(values, 'bug') !== undefined) return [];
  return guarded
    .filter(({ guard }) => guard === 'ready')
    .map(({ path }) => `fields.type.values.bug: missing, and ${path}.guard: ready needs it`);
}

function outcomesOf(document: unknown, waiting: string): readonly string[] {
  const guarded = guardedAt(document, waiting);
  if (guarded.length === 0) return [];
  const each = guarded.flatMap(({ path, to, guard }, index) => {
    const first = guarded.slice(0, index).find((earlier) => earlier.guard === guard);
    return [
      ...(to === waiting ? [`${path}.guard: the waiting state is no outcome`] : []),
      ...(first === undefined ? [] : [`${path}.guard: "${guard}" is already the guard of ${first.path}`]),
    ];
  });
  const missing = CONCLUSIONS.filter((conclusion) => !guarded.some(({ guard }) => guard === conclusion));
  return [
    ...each,
    ...missing.map((conclusion) => `states.${waiting}.transitions: no transition has guard: ${conclusion}`),
    ...closeAsProblems(document, guarded),
    ...bugProblems(document, guarded),
  ];
}

export function outcomeProblems(document: unknown): readonly string[] {
  const waiting = valueAt(document, 'waiting');
  return [
    ...misplacedProblems(document, waiting),
    ...(typeof waiting === 'string' ? outcomesOf(document, waiting) : []),
  ];
}
