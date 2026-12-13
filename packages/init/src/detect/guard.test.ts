import { describe, expect, it } from 'vitest';
import type { Facts } from '../plan/facts.types.ts';
import { assertCanApply, assertNoConflicts, HarnessStop } from './guard.pure.ts';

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

const conflictStopOf = (conflicts: string[]): HarnessStop | undefined => {
  try {
    assertNoConflicts(conflicts);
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

    it('stops on an existing toolchain, names it and says upgrading is not supported yet', () => {
      // ARRANGE
      const facts: Facts = { ...greenfield, existing: [{ where: 'eslint.config.mjs', what: 'ESLint config' }] };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual?.reason).toBe('brownfield');
      expect(actual?.message).toContain('eslint.config.mjs');
      expect(actual?.message).toContain('Upgrading an existing harness is not supported yet');
    });
  });
  describe('assertNoConflicts', () => {
    it('names each conflict and says how to go on, without blaming a harness that is not there', () => {
      // ARRANGE
      const conflicts = ['package.json: script "test" is "jest", init would set "vitest run"', 'knip.json exists'];
      // ACT
      const actual = conflictStopOf(conflicts);
      // ASSERT
      expect(actual?.reason).toBe('conflict');
      expect(actual?.message).toContain('  - package.json: script "test" is "jest"');
      expect(actual?.message).toContain('  - knip.json exists');
      expect(actual?.message).toContain('commit, and run init again');
      expect(actual?.message).not.toContain('harness');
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
