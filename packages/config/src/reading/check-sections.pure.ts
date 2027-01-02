import type { ConfigFault } from '@hancrafted/kernel';

import type { ConfigValues } from '../document/config-document.types.ts';
import { SHAPE_CHECKS } from '../section/shape-checks.pure.ts';
import { emptyKeyFaults } from './empty-keys.pure.ts';
import { shownFault } from './fault-report.pure.ts';
import { merged, ownValue } from './merge.pure.ts';
import type { AnySection, SectionValues } from './reading.types.ts';

interface CheckedSections<Sections extends readonly AnySection[]> {
  readonly value: SectionValues<Sections>;
  readonly faults: readonly ConfigFault[];
}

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
  const checked = sections.map((section) => {
    const { name, defaults, check } = section;
    const written = ownValue(values, name);
    const { value, faults } = check(merged(defaults, written), SHAPE_CHECKS);
    const all = [...faults, ...emptyKeyFaults(written, section, faults)];
    return { name, value, faults: all.map((fault) => withName(name, fault)) };
  });
  return {
    value: Object.fromEntries(checked.map(({ name, value }) => [name, value])) as SectionValues<Sections>,
    faults: [...top.faults, ...checked.flatMap(({ faults }) => faults)],
  };
}

export function defaultValues<const Sections extends readonly AnySection[]>(
  sections: Sections,
): SectionValues<Sections> {
  const { value, faults } = checkSections({}, sections);
  if (faults.length > 0) throw new Error(`a section refuses its own defaults: ${faults.map(shownFault).join('; ')}`);
  return value;
}
