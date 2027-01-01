import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

interface Manifest {
  readonly devDependencies: Readonly<Record<string, string>>;
}

const EXACT = /^\d+\.\d+\.\d+$/;
const read = (path: string): string => readFileSync(resolve(import.meta.dirname, '..', path), 'utf8');

const { devDependencies } = JSON.parse(read('package.json')) as Manifest;
const installedByInit = /export const FALLOW_VERSION = '([^']+)'/.exec(
  read('packages/init/src/integrations/fallow.pure.ts'),
)?.[1];

describe('success cases', () => {
  it('pins fallow and fallow-type-aware to one version', () => {
    // ARRANGE
    const expected = devDependencies.fallow;
    // ACT
    const typeAware = devDependencies['fallow-type-aware'];
    // ASSERT
    expect(typeAware).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(['fallow', 'fallow-type-aware'])('names %s when its version is a range', (name) => {
    // ARRANGE
    const exact = EXACT;
    // ACT
    const version = devDependencies[name];
    // ASSERT
    expect(version).toMatch(exact);
  });
});

describe('edge cases', () => {
  it('uses the version that init installs', () => {
    // ARRANGE
    const expected = installedByInit;
    // ACT
    const version = devDependencies.fallow;
    // ASSERT
    expect(version).toBe(expected);
  });
});
