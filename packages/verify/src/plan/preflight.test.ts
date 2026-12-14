import { describe, expect, it } from 'vitest';

import { findViolations, HEALTHY_CHECKOUT, violationLines } from './preflight.pure.ts';

describe('success cases', () => {
  describe('findViolations', () => {
    it('passes a healthy checkout', () => {
      // ARRANGE
      // ACT
      const actual = findViolations(HEALTHY_CHECKOUT);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it.each([
      ['not-a-repository', { inRepository: false }],
      ['node-modules-symlink', { nodeModules: 'symlink' as const }],
      ['node-modules-missing', { nodeModules: 'missing' as const }],
      ['node-modules-stale', { nodeModules: 'stale' as const }],
      ['hooks-not-installed', { hooksNotInstalled: true }],
      ['hook-missing', { missingHooks: ['pre-push'] }],
      ['core-bare', { coreBare: true }],
      ['core-symlinks-disabled', { coreSymlinksDisabled: true }],
      ['claude-rules-not-links', { claudeRulesNotLinks: ['HADR-001.md'] }],
    ])('names %s with a problem and a fix', (id, change) => {
      // ARRANGE
      // ACT
      const [violation, ...rest] = findViolations({ ...HEALTHY_CHECKOUT, ...change });
      // ASSERT
      expect(rest).toEqual([]);
      expect(violation?.id).toBe(id);
      expect(violation?.problem).not.toBe('');
      expect(violation?.fix).not.toBe('');
    });
  });

  describe('violationLines', () => {
    it('prints the id, the problem and the fix', () => {
      // ARRANGE
      // ACT
      const lines = violationLines(findViolations({ ...HEALTHY_CHECKOUT, coreBare: true }));
      // ASSERT
      expect(lines[0]).toContain('✖ preflight [core-bare]');
      expect(lines[0]).toContain('fix: Run `git config core.bare false`');
    });
  });
});

describe('failure cases', () => {
  describe('findViolations', () => {
    it('refuses node_modules that lag package-lock.json and says to run npm ci', () => {
      // ARRANGE
      const facts = { ...HEALTHY_CHECKOUT, nodeModules: 'stale' as const };
      // ACT
      const [violation] = findViolations(facts);
      // ASSERT
      expect(violation?.fix).toContain('npm ci');
    });

    it('reports only the missing repository, since no other check means anything without one', () => {
      // ARRANGE
      const facts = { ...HEALTHY_CHECKOUT, inRepository: false, nodeModules: 'missing' as const, coreBare: true };
      // ACT
      const ids = findViolations(facts).map((violation) => violation.id);
      // ASSERT
      expect(ids).toEqual(['not-a-repository']);
    });

    it('reports every violation at once', () => {
      // ARRANGE
      // ACT
      const ids = findViolations({ ...HEALTHY_CHECKOUT, coreBare: true, hooksNotInstalled: true }).map((v) => v.id);
      // ASSERT
      expect(ids).toEqual(['hooks-not-installed', 'core-bare']);
    });
  });
});

describe('edge cases', () => {
  describe('findViolations', () => {
    it('names every missing hook', () => {
      // ARRANGE
      const missingHooks = ['pre-commit', 'pre-push'];
      // ACT
      const [violation] = findViolations({ ...HEALTHY_CHECKOUT, missingHooks });
      // ASSERT
      expect(violation?.problem).toContain('pre-commit, pre-push');
    });

    it('lists the entries that are not links', () => {
      // ARRANGE
      // ACT
      const [violation] = findViolations({ ...HEALTHY_CHECKOUT, claudeRulesNotLinks: ['A.md', 'B.md'] });
      // ASSERT
      expect(violation?.problem).toContain('A.md, B.md');
    });
  });
});
