import { entriesOf, valueAt } from './shape.pure.ts';
import { transitionsAt } from './transitions.pure.ts';

const RESERVED_VALUE = 'none';

const SEPARATORS = /[,"]/;

interface Labelled {
  readonly path: string;
  readonly label: string;
}

const statesOf = (document: unknown) => entriesOf(valueAt(document, 'states'));

const stateExists = (document: unknown, name: string): boolean => statesOf(document).some(([state]) => state === name);

function waitingProblems(document: unknown): readonly string[] {
  const waiting = valueAt(document, 'waiting');
  if (typeof waiting !== 'string') return [];
  if (!stateExists(document, waiting)) return [`waiting: there is no state ${JSON.stringify(waiting)}`];
  const state = valueAt(valueAt(document, 'states'), waiting);
  if (valueAt(state, 'label') !== undefined) return [];
  return [`waiting: the state ${JSON.stringify(waiting)} has no label, so no ticket can be in it`];
}

function targetProblems(document: unknown, state: string): readonly string[] {
  const targets = transitionsAt(document, state).map((transition) => valueAt(transition, 'to'));
  const path = (index: number) => `states.${state}.transitions[${index}]`;
  return targets.flatMap((to, index) => {
    if (typeof to !== 'string') return [];
    if (!stateExists(document, to)) return [`${path(index)}.to: there is no state ${JSON.stringify(to)}`];
    const first = targets.indexOf(to);
    return first === index ? [] : [`${path(index)}.to: ${JSON.stringify(to)} is already the target of ${path(first)}`];
  });
}

const transitionProblems = (document: unknown): readonly string[] =>
  statesOf(document).flatMap(([name]) => targetProblems(document, name));

const missingLabelProblems = (document: unknown): readonly string[] =>
  statesOf(document)
    .filter(([, state]) => valueAt(state, 'label') === undefined && valueAt(state, 'closeAs') === undefined)
    .map(([name]) => `states.${name}.label: a state that does not close needs a label`);

const valuesOf = (document: unknown) =>
  entriesOf(valueAt(document, 'fields')).flatMap(([name, field]) =>
    entriesOf(valueAt(field, 'values')).map(([value]) => ({ name, field, value })),
  );

const reservedProblems = (document: unknown): readonly string[] =>
  valuesOf(document)
    .filter(({ value }) => value === RESERVED_VALUE)
    .map(({ name }) => `fields.${name}.values.none: "none" is reserved for a ticket that no value fits`);

const textOr = (value: unknown, fallback: string): string => (typeof value === 'string' ? value : fallback);

function labelled(document: unknown): readonly Labelled[] {
  const states = statesOf(document).flatMap(([name, state]) => {
    const label = valueAt(state, 'label');
    return typeof label === 'string' ? [{ path: `states.${name}`, label }] : [];
  });
  const values = valuesOf(document).map(({ name, field, value }) => ({
    path: `fields.${name}.values.${value}`,
    label: `${textOr(valueAt(field, 'labelPrefix'), '')}${value}`,
  }));
  return [...states, ...values];
}

function repeatedLabelProblems(document: unknown): readonly string[] {
  const all = labelled(document);
  return all.flatMap(({ path, label }, index) => {
    const key = label.toLowerCase();
    const first = all.slice(0, index).find((earlier) => earlier.label.toLowerCase() === key);
    return first === undefined ? [] : [`${path}: the label ${JSON.stringify(label)} is already used by ${first.path}`];
  });
}

const separatorProblems = (document: unknown): readonly string[] =>
  labelled(document)
    .filter(({ label }) => SEPARATORS.test(label))
    .map(
      ({ path, label }) =>
        `${path}: the label ${JSON.stringify(label)} holds a comma or a quote, which gh reads as syntax`,
    );

function listProblems(document: unknown): readonly string[] {
  const list = valueAt(document, 'list');
  if (!Array.isArray(list)) return [];
  if (list.length === 0) return ['list: must not be empty'];
  const fields = new Set(entriesOf(valueAt(document, 'fields')).map(([name]) => name));
  return list.flatMap((name: unknown, index) => {
    if (typeof name !== 'string') return [];
    if (!fields.has(name)) return [`list[${index}]: there is no field ${JSON.stringify(name)}`];
    return list.indexOf(name) === index
      ? []
      : [`list[${index}]: the field ${JSON.stringify(name)} is already in the list`];
  });
}

function ticketFileProblems(document: unknown): readonly string[] {
  const names = entriesOf(valueAt(document, 'ticketFile'));
  return names.flatMap(([key, name], index) => {
    const first = names.slice(0, index).find(([, earlier]) => earlier === name);
    return first === undefined
      ? []
      : [`ticketFile.${key}: the key ${JSON.stringify(name)} is already used by ticketFile.${first[0]}`];
  });
}

export const referenceProblems = (document: unknown): readonly string[] =>
  [
    waitingProblems,
    transitionProblems,
    missingLabelProblems,
    reservedProblems,
    repeatedLabelProblems,
    separatorProblems,
    listProblems,
    ticketFileProblems,
  ].flatMap((problems) => problems(document));
