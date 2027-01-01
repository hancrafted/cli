import type { FsRead } from '@hancrafted/kernel';

import { parseConfig } from '../document/config-document.pure.ts';
import type { LocatedFault } from '../document/config-document.types.ts';
import { checkSections, located } from './check-sections.pure.ts';
import { configPathOf, unreadFault } from './config-file.pure.ts';
import { faultLines } from './fault-lines.pure.ts';
import { OWN_SECTIONS } from './own-sections.pure.ts';
import type { AnySection, ConfigPlace, ConfigReading, RefusedConfig, ResolvedConfig } from './reading.types.ts';

const refused = (file: string, faults: readonly LocatedFault[]): RefusedConfig => ({
  kind: 'refused',
  file,
  faults: faults.map(({ fault }) => fault),
  lines: faultLines(file, faults),
});

export function resolveConfig<const Sections extends readonly AnySection[]>(
  sections: Sections,
  place: ConfigPlace,
  content: FsRead,
): ConfigReading<ResolvedConfig<Sections>> {
  const file = configPathOf(place);
  if (content.kind === 'missing' && place.named === undefined) {
    return {
      kind: 'resolved',
      file: undefined,
      value: checkSections({}, [...OWN_SECTIONS, ...sections]).value as ResolvedConfig<Sections>,
    };
  }
  if (content.kind !== 'text') return refused(file, [unreadFault(content)]);
  const document = parseConfig(content.text);
  if (document.kind === 'broken') return refused(file, document.faults);
  const { value, faults } = checkSections(document.values, [...OWN_SECTIONS, ...sections]);
  if (faults.length > 0) return refused(file, located(faults, document));
  return { kind: 'resolved', file, value: value as ResolvedConfig<Sections> };
}
