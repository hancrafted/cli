import { describe, expect, it } from 'vitest';

import { installIsStale } from './install-drift.pure.ts';

const lockOf = (packages: Record<string, unknown>): string => JSON.stringify({ lockfileVersion: 3, packages });

const ROOT = { name: 'project', version: '1.0.0' };
const VITEST = { version: '5.1.2', resolved: 'https://registry.npmjs.org/vitest/-/vitest-5.1.2.tgz' };
const WORKSPACE = { resolved: 'packages/kernel', link: true };

describe('success cases', () => {
  describe('installIsStale', () => {
    it('passes an install whose entries match the lock, the root entry aside', () => {
      // ARRANGE
      const lock = lockOf({ '': ROOT, 'node_modules/vitest': VITEST, 'node_modules/@x/kernel': WORKSPACE });
      const installed = lockOf({ 'node_modules/vitest': VITEST, 'node_modules/@x/kernel': WORKSPACE });
      // ACT
      const stale = installIsStale(lock, installed);
      // ASSERT
      expect(stale).toBe(false);
    });
  });
});

describe('failure cases', () => {
  describe('installIsStale', () => {
    it.each([
      ['node_modules/.package-lock.json is missing', undefined],
      ['a locked package is not installed', lockOf({})],
      ['an installed package has another version', lockOf({ 'node_modules/vitest': { ...VITEST, version: '5.1.1' } })],
      [
        'a package the lock dropped is still installed',
        lockOf({ 'node_modules/vitest': VITEST, 'node_modules/gone': VITEST }),
      ],
    ])('fails when %s', (_case, installed) => {
      // ARRANGE
      const lock = lockOf({ '': ROOT, 'node_modules/vitest': VITEST });
      // ACT
      const stale = installIsStale(lock, installed);
      // ASSERT
      expect(stale).toBe(true);
    });
  });
});

describe('edge cases', () => {
  describe('installIsStale', () => {
    it('passes an optional package that this platform did not install', () => {
      // ARRANGE
      const lock = lockOf({ 'node_modules/fsevents': { version: '2.3.3', optional: true } });
      const installed = lockOf({});
      // ACT
      const stale = installIsStale(lock, installed);
      // ASSERT
      expect(stale).toBe(false);
    });

    it.each([
      ['no package-lock.json', undefined],
      ['a package-lock.json that is not JSON', '{'],
      ['a lockfile with no packages map', JSON.stringify({ lockfileVersion: 1, dependencies: {} })],
    ])('leaves a project with %s to its package manager', (_case, lock) => {
      // ARRANGE
      const installed = undefined;
      // ACT
      const stale = installIsStale(lock, installed);
      // ASSERT
      expect(stale).toBe(false);
    });
  });
});
