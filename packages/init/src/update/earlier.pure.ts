import type { Manifest, Recorded } from './manifest.types.ts';
import type { Part, PartKey } from './part.types.ts';

export function toolPartsBeyond(earlier: Manifest['parts'], shipped: readonly Part[]): Manifest['parts'] {
  const keys = new Set<string>(shipped.map(({ key }) => key));
  const left = Object.entries(earlier).filter(([key, { policy }]) => policy === 'tool' && !keys.has(key));
  return Object.fromEntries(left) as Record<PartKey, Recorded>;
}

export const withEarlier = (manifest: Manifest, left: Manifest['parts']): Manifest => ({
  ...manifest,
  parts: { ...left, ...manifest.parts },
});
