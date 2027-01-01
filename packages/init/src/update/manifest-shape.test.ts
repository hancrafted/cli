import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sourceTreeRoot } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';

import { MANIFEST_SHAPES, manifestShape } from './manifest-shape.pure.ts';
import { writerIsAhead } from './writer.pure.ts';

const BINARY_VERSION =
  /HANCRAFTED_VERSION = '([^']+)'/.exec(
    readFileSync(join(sourceTreeRoot(), 'packages/cli/src/lib/version.pure.ts'), 'utf8'),
  )?.[1] ?? '';

const sha256 = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('hex');

const signatureOf = (shape: string): string => `sha256:${sha256(shape)}`;

const latest = MANIFEST_SHAPES.at(-1);

const BUMP =
  'the manifest shape changed: raise HANCRAFTED_VERSION and append { version, signature } for it to MANIFEST_SHAPES';

describe('success cases', () => {
  describe('the manifest this binary writes and reads', () => {
    it('has the shape the latest pin names, or HANCRAFTED_VERSION was raised with a new pin', () => {
      // ARRANGE
      const shape = manifestShape({ sha256 });
      // ACT
      const signature = signatureOf(shape);
      // ASSERT
      expect(signature, BUMP).toBe(latest?.signature);
    });
  });
});

describe('failure cases', () => {
  describe('the pins', () => {
    it('name no version above HANCRAFTED_VERSION', () => {
      // ARRANGE
      const pinned = latest?.version ?? '';
      // ACT
      const ahead = writerIsAhead(pinned, BINARY_VERSION);
      // ASSERT
      expect(ahead).toBe(false);
    });

    it('raise the version with every shape, so no shape changes inside a version', () => {
      // ARRANGE
      const pairs = MANIFEST_SHAPES.slice(1).map((pin, index) => [MANIFEST_SHAPES[index], pin] as const);
      // ACT
      const unraised = pairs.filter(([before, after]) => !writerIsAhead(after.version, before.version));
      // ASSERT
      expect(unraised).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('the pins', () => {
    it('hold one pin per shape, each a sha256 digest', () => {
      // ARRANGE
      const digest = /^sha256:[0-9a-f]{64}$/;
      // ACT
      const signatures = MANIFEST_SHAPES.map(({ signature }) => signature);
      // ASSERT
      expect(new Set(signatures).size).toBe(signatures.length);
      for (const signature of signatures) expect(signature).toMatch(digest);
    });
  });
});
