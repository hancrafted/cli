import { entriesOf, valueAt } from './shape.pure.ts';

const OF_A_STATE: Readonly<Record<string, (path: string) => string>> = {
  moves: (path) => `${path}.transitions`,
  closes: (path) => `${path}.closeAs`,
  when: () => 'the guard of a transition to this state',
};

const OF_A_PART: typeof OF_A_STATE = { moves: (path) => `${path}.transitions` };

const renamedIn = (document: unknown, group: string, renamed: typeof OF_A_STATE): readonly string[] =>
  entriesOf(valueAt(document, group)).flatMap(([name, body]) =>
    entriesOf(body).flatMap(([key]) => {
      const now = Object.hasOwn(renamed, key) ? renamed[key] : undefined;
      const path = `${group}.${name}`;
      return now === undefined ? [] : [`${path}.${key}: this key is now ${now(path)}`];
    }),
  );

export const renamedKeyProblems = (document: unknown): readonly string[] => [
  ...renamedIn(document, 'states', OF_A_STATE),
  ...renamedIn(document, 'parts', OF_A_PART),
];
