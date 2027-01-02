import type { Manifest, Recorded } from './manifest.types.ts';
import type { Part, PartKey } from './part.types.ts';

const JSON_VALUE = /^json(?:Item)?:/;

const fileOf = (key: string): string => key.slice(key.indexOf(':') + 1).split('#')[0];

export function toolPartsBeyond(earlier: Manifest['parts'], shipped: readonly Part[]): Manifest['parts'] {
  const keys = new Set<string>(shipped.map(({ key }) => key));
  const files = new Set([...keys].map(fileOf));
  const isInAFileOfNoUse = (key: string): boolean => JSON_VALUE.test(key) && !files.has(fileOf(key));
  const left = Object.entries(earlier).filter(
    ([key, { policy }]) => policy === 'tool' && !keys.has(key) && !isInAFileOfNoUse(key),
  );
  return Object.fromEntries(left) as Record<PartKey, Recorded>;
}

export const withEarlier = (manifest: Manifest, left: Manifest['parts']): Manifest => ({
  ...manifest,
  parts: { ...left, ...manifest.parts },
});
