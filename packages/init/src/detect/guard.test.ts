import { describe, expect, it } from 'vitest';
import type { Facts } from '../plan/facts.types.ts';
import { assertCanApply, HarnessStop } from './guard.pure.ts';

const greenfield: Facts = {
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  commentString: '#',
  existing: [],
};

const stopOf = (facts: Facts): HarnessStop | undefined => {
  try {
    assertCanApply(facts);
    return undefined;
  } catch (error) {
    return error as HarnessStop;
  }
};

describe('success cases', () => {
  describe('assertCanApply', () => {
    it.each(['github', 'none'] as const)('lets a greenfield npm project on the %s host through', (host) => {
      // ARRANGE
      const facts = { ...greenfield, host };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});

describe('failure cases', () => {
  describe('assertCanApply', () => {
    it.each(['pnpm', 'yarn', 'bun'] as const)('stops on %s as unsupported', (packageManager) => {
      // ARRANGE
      const facts = { ...greenfield, packageManager };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual).toBeInstanceOf(HarnessStop);
      expect(actual?.reason).toBe('unsupported');
      expect(actual?.message).toMatch(new RegExp(`${packageManager}.*not supported`, 's'));
    });

    it('stops on a GitLab remote as unsupported', () => {
      // ARRANGE
      const facts: Facts = { ...greenfield, host: 'gitlab' };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual?.message).toMatch(/gitlab.*not supported/s);
    });

    it('stops on an existing toolchain, names it and points to the update skill', () => {
      // ARRANGE
      const facts: Facts = { ...greenfield, existing: [{ where: 'eslint.config.mjs', what: 'ESLint config' }] };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual?.reason).toBe('brownfield');
      expect(actual?.message).toContain('eslint.config.mjs');
      expect(actual?.message).toContain('npx skills add hancrafted/typescript-ai-harness --skill harness-update');
    });
  });
});

describe('edge cases', () => {
  describe('assertCanApply', () => {
    it('names the package manager before it reports an existing toolchain', () => {
      // ARRANGE
      const facts: Facts = {
        ...greenfield,
        packageManager: 'yarn',
        existing: [{ where: '.archgate/', what: 'archgate harness' }],
      };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual?.reason).toBe('unsupported');
    });
  });
});
