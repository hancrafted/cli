import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { digester } from './digest.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Manifest } from './manifest.types.ts';
import type { Locator } from './part.types.ts';
import { retiredParts } from './retired.pure.ts';

const digest = digester(memoryPorts().hash)('x');

const manifestOf = (locators: readonly Locator[], policy: 'tool' | 'seed' | 'union' = 'tool'): Manifest => ({
  schema: 1,
  writer: '1.0.0',
  parts: Object.fromEntries(locators.map((locator) => [partKey(locator), { policy, digest }])),
});

describe('success cases', () => {
  describe('retiredParts', () => {
    it.each([
      { kind: 'file', path: relPath('a/b.txt') },
      { kind: 'link', path: relPath('.claude/rules/x.md') },
      { kind: 'json', path: relPath('package.json'), pointer: '/scripts/a~1b' },
      { kind: 'block', path: relPath('.husky/pre-push'), name: 'checks', comment: 'hash' },
      { kind: 'block', path: relPath('CODING_STANDARDS.md'), name: 'a#b=c%d', comment: 'html' },
    ] as const)('rebuilds the locator of a recorded %j', (locator) => {
      // ARRANGE
      const manifest = manifestOf([locator]);
      // ACT
      const retired = retiredParts(manifest, []);
      // ASSERT
      expect(retired).toEqual([{ key: partKey(locator), locator, policy: 'tool', shipped: { retired: true } }]);
    });
  });

  describe('retiredParts of union records', () => {
    it.each([
      { kind: 'line', path: relPath('.gitignore'), line: 'a#b' },
      { kind: 'jsonItem', path: relPath('.claude/settings.json'), pointer: '/permissions/allow', item: 'Bash(x=1)' },
    ] as const)('rebuilds a recorded %j as a retired union part', (locator) => {
      // ARRANGE
      const manifest = manifestOf([locator], 'union');
      // ACT
      const retired = retiredParts(manifest, []);
      // ASSERT
      expect(retired).toEqual([{ key: partKey(locator), locator, policy: 'union', shipped: { retired: true } }]);
    });
  });
});

describe('failure cases', () => {
  describe('retiredParts', () => {
    it('skips a skill record, which only the effects unit retires', () => {
      // ARRANGE
      const manifest = manifestOf([{ kind: 'skill', name: 'drive' }]);
      // ACT
      const retired = retiredParts(manifest, []);
      // ASSERT
      expect(retired).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('retiredParts', () => {
    it('skips a part the plan still ships, and keeps a seed record as a seed', () => {
      // ARRANGE
      const shipped: Locator = { kind: 'file', path: relPath('a.txt') };
      const dropped: Locator = { kind: 'file', path: relPath('b.txt') };
      const manifest = manifestOf([shipped, dropped], 'seed');
      const parts = [{ key: partKey(shipped), locator: shipped, policy: 'seed', shipped: { text: '' } } as const];
      // ACT
      const retired = retiredParts(manifest, parts);
      // ASSERT
      expect(retired.map(({ key, policy }) => ({ key, policy }))).toEqual([{ key: partKey(dropped), policy: 'seed' }]);
    });
  });
});
