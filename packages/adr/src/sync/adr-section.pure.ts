import type { ConfigSection } from '@hancrafted/kernel';

import type { AdrSettings } from './adr-settings.types.ts';

export const ADR_SECTION: ConfigSection<'adr', AdrSettings> = {
  name: 'adr',
  defaults: {},
  check: (merged, shape) => {
    const { value, faults } = shape.record(merged, [], ['packs']);
    if (value.packs === undefined) return { value: { packs: undefined }, faults };
    const packs = shape.list(value.packs, ['packs'], shape.text);
    return { value: { packs: packs.value }, faults: [...faults, ...packs.faults] };
  },
};
