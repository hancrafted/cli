import { entriesOf, valueAt } from './shape.pure.ts';

export const CONCLUSIONS = ['solved', 'gone', 'ready', 'otherwise'] as const;

interface Said {
  readonly name: string;
  readonly when: string;
}

const isConclusion = (when: unknown): when is string => CONCLUSIONS.some((each) => each === when);

const saidIn = (document: unknown): readonly Said[] =>
  entriesOf(valueAt(document, 'states')).flatMap(([name, state]) => {
    const when = valueAt(state, 'when');
    return isConclusion(when) ? [{ name, when }] : [];
  });

export function outcomeProblems(document: unknown): readonly string[] {
  const said = saidIn(document);
  if (said.length === 0) return [];
  const waiting = valueAt(document, 'waiting');
  const each = said.flatMap(({ name, when }, index) => {
    const first = said.slice(0, index).find((earlier) => earlier.when === when);
    return [
      ...(name === waiting ? [`states.${name}.when: the waiting state is no outcome`] : []),
      ...(first === undefined ? [] : [`states.${name}.when: "${when}" is already said by states.${first.name}`]),
    ];
  });
  const missing = CONCLUSIONS.filter((conclusion) => !said.some(({ when }) => when === conclusion));
  return [...each, ...missing.map((conclusion) => `states: no state says when: ${conclusion}`)];
}
