import type { ConfigKey } from '@hancrafted/kernel';

import type { ConfigLayer, OlderSections } from './reading.types.ts';

const NOTHING: ConfigLayer = { values: {}, placeOf: (key) => ({ file: '', line: 1, key }) };

export function filledFrom(older: OlderSections | undefined, layer: ConfigLayer = NOTHING): ConfigLayer {
  if (older === undefined) return layer;
  const { file, values } = older;
  const isOlder = ([section]: ConfigKey): boolean =>
    typeof section === 'string' && Object.hasOwn(values, section) && !Object.hasOwn(layer.values, section);
  return {
    values: { ...values, ...layer.values },
    placeOf: (key) => (isOlder(key) ? { file, line: 1, key } : layer.placeOf(key)),
  };
}
