import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sourceTreeRoot } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { digester } from './digest.pure.ts';
import { MANIFEST_PATH, parseManifest } from './manifest.pure.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import { adoptUnrecordedDevDependencies } from './migrate.pure.ts';
import type { Observed } from './migrate.types.ts';
import type { Digest, PartKey } from './part.types.ts';

const PROMPTFOO = 'json:package.json#/devDependencies/promptfoo' as PartKey;

const ARCHGATE = 'json:package.json#/devDependencies/archgate' as PartKey;

const HUSKY = 'json:package.json#/devDependencies/husky' as PartKey;

const EVAL_SCRIPT = 'json:package.json#/scripts/eval' as PartKey;

const OLDER_RANGE = '"~0.127.0"';

const RECORDED_BY_0_3_0 = {
  policy: 'tool',
  digest: 'sha256:f187a620da50b92d7a83ba6f2157746429af52c21ed63187a1c5036dd64c8e31' as Digest,
} as const;

const digest = digester(memoryPorts().hash);

function frozenManifest(name: string): Manifest {
  const path = join(sourceTreeRoot(), 'packages/init/fixtures/inits', name);
  const { files } = JSON.parse(readFileSync(path, 'utf8')) as { files: Record<string, string> };
  return parseManifest(files[MANIFEST_PATH] ?? '', '9.9.9');
}

const FIRST_MANIFEST = frozenManifest('first-manifest-a6a46b61.json');

const CURRENT_0_2_0 = frozenManifest('current-06820cd6.json');

const withParts = (manifest: Manifest, parts: Readonly<Record<string, Recorded>>): Manifest => ({
  ...manifest,
  parts: { ...manifest.parts, ...parts },
});

const withoutParts = (manifest: Manifest, drop: (key: string) => boolean): Manifest => ({
  ...manifest,
  parts: Object.fromEntries(Object.entries(manifest.parts).filter(([key]) => !drop(key))),
});

const observedOf = (text: string | undefined): Observed => ({ currents: new Map([[PROMPTFOO, text]]), digest });

describe('success cases', () => {
  describe('adoptUnrecordedDevDependencies', () => {
    it('records promptfoo "~0.127.0" as the tool part a 0.3.0 init records, on the first manifest an init wrote', () => {
      // ARRANGE
      const onDisk = FIRST_MANIFEST;
      // ACT
      const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated.parts[PROMPTFOO]).toEqual(RECORDED_BY_0_3_0);
    });
  });
});

describe('failure cases', () => {
  describe('adoptUnrecordedDevDependencies', () => {
    it.each(['"^0.127.0"', '"~0.127.0 "', '"~0.127.1"', '"0.127.0"'])(
      'leaves promptfoo %s unrecorded, so update reads it as unknown',
      (text) => {
        // ARRANGE
        const onDisk = FIRST_MANIFEST;
        // ACT
        const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(text));
        // ASSERT
        expect(migrated).toBe(onDisk);
      },
    );

    it('leaves an absent promptfoo unrecorded', () => {
      // ARRANGE
      const onDisk = FIRST_MANIFEST;
      // ACT
      const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(undefined));
      // ASSERT
      expect(migrated).toBe(onDisk);
    });

    it('leaves promptfoo unrecorded when update read no manifest: init, --adopt and the bootstrap', () => {
      // ARRANGE
      const owned = FIRST_MANIFEST;
      // ACT
      const migrated = adoptUnrecordedDevDependencies(owned, undefined, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated).toBe(owned);
    });

    it('leaves promptfoo unrecorded when the manifest records another dev dependency, as a 0.3.0 manifest does when its init installed one', () => {
      // ARRANGE
      const onDisk = withParts(FIRST_MANIFEST, { [ARCHGATE]: { policy: 'tool', digest: digest('"~0.62.0"') } });
      // ACT
      const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated).toBe(onDisk);
    });

    it('leaves promptfoo unrecorded when the manifest holds no record of the eval script the same init wrote', () => {
      // ARRANGE
      const onDisk = withoutParts(FIRST_MANIFEST, (key) => key === EVAL_SCRIPT);
      // ACT
      const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated).toBe(onDisk);
    });

    it('leaves promptfoo unrecorded when the user kept the eval script, so the record is no evidence init wrote it', () => {
      // ARRANGE
      const onDisk = withParts(FIRST_MANIFEST, { [EVAL_SCRIPT]: { policy: 'kept' } });
      // ACT
      const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated).toBe(onDisk);
    });

    it('leaves a hand-installed promptfoo unrecorded when a manifest without eval records meets eval newly enabled', () => {
      // ARRANGE
      const onDisk = withoutParts(CURRENT_0_2_0, (key) => /evals\/|scripts\/eval|promptfoo/.test(key));
      // ACT
      const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated).toBe(onDisk);
    });

    it('leaves a promptfoo record the user kept as it is', () => {
      // ARRANGE
      const onDisk = withParts(FIRST_MANIFEST, { [PROMPTFOO]: { policy: 'kept' } });
      // ACT
      const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated).toBe(onDisk);
    });
  });
});

describe('edge cases', () => {
  describe('adoptUnrecordedDevDependencies', () => {
    it('leaves a manifest that records promptfoo already, as the current init wrote it, unchanged', () => {
      // ARRANGE
      const onDisk = CURRENT_0_2_0;
      // ACT
      const migrated = adoptUnrecordedDevDependencies(onDisk, onDisk, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated).toBe(onDisk);
    });

    it('reads the evidence from the manifest on disk, not from the union bases update added from the init commit', () => {
      // ARRANGE
      const owned = withParts(FIRST_MANIFEST, { [HUSKY]: { policy: 'union', digest: digest('"~9.1.7"') } });
      // ACT
      const migrated = adoptUnrecordedDevDependencies(owned, FIRST_MANIFEST, observedOf(OLDER_RANGE));
      // ASSERT
      expect(migrated.parts[PROMPTFOO]).toEqual(RECORDED_BY_0_3_0);
      expect(migrated.parts[HUSKY]).toEqual(owned.parts[HUSKY]);
    });
  });
});
