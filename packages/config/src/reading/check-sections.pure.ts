import type { ConfigDocument, ConfigValues, LocatedFault } from '../document/config-document.types.ts';
import type { ConfigFault, ConfigKey } from '../section/section.types.ts';
import { SHAPE_CHECKS } from '../section/shape-checks.pure.ts';
import { merged, ownValue } from './merge.pure.ts';
import type { AnySection, SectionValues } from './reading.types.ts';

interface CheckedSections<Sections extends readonly AnySection[]> {
  readonly value: SectionValues<Sections>;
  readonly faults: readonly ConfigFault[];
}

const isBelow = (key: ConfigKey, other: ConfigKey): boolean =>
  key.length > other.length && other.every((part, index) => part === key[index]);

export const placeOf = ({ key, foundAt }: ConfigFault): ConfigKey => foundAt ?? key;

const withoutConsequences = (faults: readonly ConfigFault[]): ConfigFault[] =>
  faults.filter((fault) => !faults.some((other) => isBelow(placeOf(fault), placeOf(other))));

function withName(name: string, fault: ConfigFault): ConfigFault {
  const key = [name, ...fault.key];
  return fault.foundAt === undefined ? { ...fault, key } : { ...fault, key, foundAt: [name, ...fault.foundAt] };
}

export function checkSections<const Sections extends readonly AnySection[]>(
  values: ConfigValues,
  sections: Sections,
): CheckedSections<Sections> {
  const names = sections.map(({ name }) => name);
  const top = SHAPE_CHECKS.record(values, [], names);
  const checked = sections.map(({ name, defaults, check }) => {
    const { value, faults } = check(merged(defaults, ownValue(values, name)), SHAPE_CHECKS);
    return { name, value, faults: faults.map((fault) => withName(name, fault)) };
  });
  return {
    value: Object.fromEntries(checked.map(({ name, value }) => [name, value])) as SectionValues<Sections>,
    faults: withoutConsequences([...top.faults, ...checked.flatMap(({ faults }) => faults)]),
  };
}

export function located(faults: readonly ConfigFault[], { lineOf }: ConfigDocument): LocatedFault[] {
  return faults
    .map((fault) => ({ fault, line: lineOf(placeOf(fault)) }))
    .toSorted((one, other) => one.line - other.line);
}
