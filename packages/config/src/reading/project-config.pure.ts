import type { ConfigValues } from '../document/config-document.types.ts';
import { checkSections } from './check-sections.pure.ts';
import { reportOf } from './fault-report.pure.ts';
import { OWN_SECTIONS } from './own-sections.pure.ts';
import type { AnySection, ConfigLayer, FaultReport, ResolvedConfig } from './reading.types.ts';

export const withOwn = <const Sections extends readonly AnySection[]>(sections: Sections) =>
  [...OWN_SECTIONS, ...sections] as const;

export function resolvedFrom<const Sections extends readonly AnySection[]>(
  layer: ConfigLayer,
  sections: Sections,
): { readonly value: ResolvedConfig<Sections>; readonly written: ConfigValues } | FaultReport {
  const { value, faults } = checkSections(layer.values, withOwn(sections));
  return faults.length > 0
    ? reportOf(faults, layer)
    : { value: value as ResolvedConfig<Sections>, written: layer.values };
}
