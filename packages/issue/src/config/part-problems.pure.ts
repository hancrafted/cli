import { entriesOf, valueAt } from './shape.pure.ts';

interface Member {
  readonly part: string;
  readonly path: string;
  readonly name: string;
}

interface Membership {
  readonly key: 'fields' | 'transitions';
  readonly kind: 'field' | 'state';
  readonly known: 'fields' | 'states';
}

const FIELDS: Membership = { key: 'fields', kind: 'field', known: 'fields' };

const TRANSITIONS: Membership = { key: 'transitions', kind: 'state', known: 'states' };

const partsOf = (document: unknown) => entriesOf(valueAt(document, 'parts'));

const namesAt = (value: unknown, key: string): readonly unknown[] => {
  const list = valueAt(value, key);
  return Array.isArray(list) ? list : [];
};

const membersOf = (document: unknown, key: string): readonly Member[] =>
  partsOf(document).flatMap(([part, body]) =>
    namesAt(body, key).flatMap((name, index) =>
      typeof name === 'string' ? [{ part, path: `parts.${part}.${key}[${index}]`, name }] : [],
    ),
  );

function membershipProblems(document: unknown, { key, kind, known }: Membership): readonly string[] {
  const names = new Set(entriesOf(valueAt(document, known)).map(([name]) => name));
  const members = membersOf(document, key);
  return members.flatMap(({ path, name }, index) => {
    if (!names.has(name)) return [`${path}: there is no ${kind} ${JSON.stringify(name)}`];
    const first = members.slice(0, index).find((earlier) => earlier.name === name);
    return first === undefined
      ? []
      : [`${path}: the ${kind} ${JSON.stringify(name)} is already in parts.${first.part}`];
  });
}

function homelessFields(document: unknown): readonly string[] {
  const placed = new Set(membersOf(document, 'fields').map(({ name }) => name));
  return entriesOf(valueAt(document, 'fields'))
    .filter(([name]) => !placed.has(name))
    .map(([name]) => `fields.${name}: is in no part`);
}

function sinceProblems(document: unknown): readonly string[] {
  return partsOf(document).flatMap(([part, body]) => {
    const second = valueAt(body, 'step') === 2;
    if (second === (valueAt(body, 'since') !== undefined)) return [];
    return [`parts.${part}.since: ${second ? 'step 2 needs since' : 'only step 2 takes since'}`];
  });
}

function orderProblems(document: unknown): readonly string[] {
  const steps = new Map(partsOf(document).map(([part, body]) => [part, valueAt(body, 'step')]));
  return membersOf(document, 'after').flatMap(({ part, path, name }) => {
    if (!steps.has(name)) return [`${path}: there is no part ${JSON.stringify(name)}`];
    const tooEarly = steps.get(part) === 2 && steps.get(name) === 1;
    return tooEarly ? [`parts.${part}.step: it cannot be 2 while parts.${name} is on step 1`] : [];
  });
}

function barProblems(document: unknown): readonly string[] {
  return partsOf(document).flatMap(([part, body]) => {
    const bar = valueAt(body, 'bar');
    if (bar === undefined) return [];
    const earns = valueAt(bar, 'score') !== undefined || valueAt(bar, 'confirmed') !== undefined;
    const of = valueAt(valueAt(bar, 'keeps'), 'of');
    const least = valueAt(valueAt(bar, 'keeps'), 'least');
    return [
      ...(earns ? [] : [`parts.${part}.bar: needs "score" or "confirmed"`]),
      ...(typeof of === 'number' && typeof least === 'number' && least > of
        ? [`parts.${part}.bar.keeps.least: cannot be above "of"`]
        : []),
    ];
  });
}

export const partProblems = (document: unknown): readonly string[] => [
  ...membershipProblems(document, FIELDS),
  ...membershipProblems(document, TRANSITIONS),
  ...homelessFields(document),
  ...sinceProblems(document),
  ...orderProblems(document),
  ...barProblems(document),
];
