import { describe, expect, it } from 'vitest';

import { GREENFIELD } from '../testing.ts';
import type { Facts } from './facts.types.ts';
import { assertCanApply, assertNoConflicts, assertNotInitialised, HarnessStop } from './guard.pure.ts';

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
    it.each(['github', 'none'] as const)('lets a GREENFIELD npm project on the %s host through', (host) => {
      // ARRANGE
      const facts = { ...GREENFIELD, host };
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
      const facts = { ...GREENFIELD, packageManager };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual).toBeInstanceOf(HarnessStop);
      expect(actual?.message).toMatch(new RegExp(`${packageManager}.*not supported`, 's'));
    });

    it('names the host of a remote that is not GitHub, and says what init works with', () => {
      // ARRANGE
      const facts: Facts = { ...GREENFIELD, host: 'other', remoteHost: 'git.example.org' };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual?.message).toContain('git.example.org');
      expect(actual?.message).toContain('GitHub origin');
      expect(actual?.message).toContain('no origin remote');
      expect(actual?.message).toContain('Nothing was changed.');
    });

    it('lets a project with an existing toolchain through, since init judges its files itself', () => {
      // ARRANGE
      const facts: Facts = { ...GREENFIELD, existing: [{ where: 'eslint.config.mjs', what: 'ESLint config' }] };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });

  describe('assertNotInitialised', () => {
    it('stops on a recorded manifest and points to hancrafted update', () => {
      // ARRANGE
      const stopOf = (): void => assertNotInitialised('.hancrafted/manifest.json', true);
      // ACT
      // ASSERT
      expect(stopOf).toThrow(/\.hancrafted\/manifest\.json exists.*hancrafted update/s);
    });
  });

  describe('assertNoConflicts', () => {
    it('names each conflict and says how to go on, without blaming a harness that is not there', () => {
      // ARRANGE
      const conflicts = ['conflict edited json:package.json#/scripts/test', '    -"jest"'];
      // ACT
      const actual = conflictStopOf(conflicts);
      // ASSERT
      expect(actual?.message).toContain('conflict edited json:package.json#/scripts/test');
      expect(actual?.message).toContain('init --keep=<path>');
      expect(actual?.message).toContain('Nothing was changed.');
      expect(actual?.message).not.toContain('harness');
    });
  });
});

describe('edge cases', () => {
  describe('assertCanApply', () => {
    it('names an unsupported package manager even when the project has a toolchain', () => {
      // ARRANGE
      const facts: Facts = {
        ...GREENFIELD,
        packageManager: 'yarn',
        existing: [{ where: '.archgate/', what: 'archgate harness' }],
      };
      // ACT
      const actual = stopOf(facts);
      // ASSERT
      expect(actual?.message).toContain('Package manager "yarn"');
    });
  });
});
