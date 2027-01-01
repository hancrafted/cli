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
  parts: Object.fromEntries(
    locators.map((locator) => [
      partKey(locator),
      { policy, digest, ...(locator.kind === 'block' ? { comment: locator.comment } : {}) },
    ]),
  ),
});

describe('success cases', () => {
  describe('retiredParts', () => {
    it.each([
      { kind: 'file', path: relPath('a/b.txt') },
      { kind: 'link', path: relPath('.claude/rules/x.md') },
      { kind: 'json', path: relPath('package.json'), pointer: '/scripts/a~1b' },
      { kind: 'block', path: relPath('.husky/pre-push'), name: 'checks', comment: 'hash' },
      { kind: 'block', path: relPath('CODING_STANDARDS.md'), name: 'a#b=c%d', comment: 'html' },
      { kind: 'block', path: relPath('docs/page.html'), name: 'nav', comment: 'html' },
      { kind: 'block', path: relPath('notes.md'), name: 'odd', comment: 'hash' },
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
    it('rebuilds a skill record as a retired skill part', () => {
      // ARRANGE
      const locator: Locator = { kind: 'skill', name: 'drive' };
      const manifest = manifestOf([locator]);
      // ACT
      const retired = retiredParts(manifest, []);
      // ASSERT
      expect(retired).toEqual([{ key: partKey(locator), locator, policy: 'tool', shipped: { retired: true } }]);
    });
  });
});

describe('edge cases', () => {
  describe('retiredParts', () => {
    it('takes a kept block record, which names no comment style and is never written', () => {
      // ARRANGE
      const key = partKey({ kind: 'block', path: relPath('docs/page.html'), name: 'nav', comment: 'html' });
      const manifest: Manifest = { schema: 1, writer: '1.0.0', parts: { [key]: { policy: 'kept' } } };
      // ACT
      const retired = retiredParts(manifest, []);
      // ASSERT
      expect(retired.map((part) => part.key)).toEqual([key]);
    });

    it.each([
      { path: 'docs/page.md', name: 'nav', comment: 'html' },
      { path: '.husky/pre-push', name: 'checks', comment: 'hash' },
      { path: 'AGENTS.md', name: 'a#b', comment: 'html' },
    ] as const)(
      'reads the comment style of a block record from the path of $path when the record names none',
      (block) => {
        // ARRANGE
        const locator: Locator = { kind: 'block', path: relPath(block.path), name: block.name, comment: block.comment };
        const manifest: Manifest = {
          schema: 1,
          writer: '1.0.0',
          parts: { [partKey(locator)]: { policy: 'tool', digest } },
        };
        // ACT
        const retired = retiredParts(manifest, []);
        // ASSERT
        expect(retired).toEqual([{ key: partKey(locator), locator, policy: 'tool', shipped: { retired: true } }]);
      },
    );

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
