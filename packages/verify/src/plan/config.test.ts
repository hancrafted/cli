import { describe, expect, it } from 'vitest';

import { parseVerifyConfig } from './config.pure.ts';

describe('success cases', () => {
  describe('parseVerifyConfig', () => {
    it('keeps the phase an extra step names and leaves it off when none is named', () => {
      // ARRANGE
      const steps = [
        { name: 'a', command: 'a', phase: 3 },
        { name: 'b', command: 'b' },
      ];
      // ACT
      const { extraSteps } = parseVerifyConfig({ extraVerifySteps: steps }, 'main');
      // ASSERT
      expect(extraSteps.map((step) => step.phase)).toEqual([3, undefined]);
    });

    it('reads the git hooks the repository must have', () => {
      // ARRANGE
      // ACT
      const { hooks } = parseVerifyConfig({ hooks: ['pre-commit', 'pre-push'] }, 'main');
      // ASSERT
      expect(hooks).toEqual(['pre-commit', 'pre-push']);
    });

    it('reads the mutation score threshold and the pre-push time cap', () => {
      // ARRANGE
      // ACT
      const { mutation } = parseVerifyConfig({ mutationMinScore: 80, mutationTimeBudgetSeconds: 120 }, 'main');
      // ASSERT
      expect(mutation).toEqual({ minScore: 80, timeBudgetSeconds: 120 });
    });

    it('reads the package glob as one folder glob or a list of them', () => {
      // ARRANGE
      const one = { packageGlob: 'packages/*/src' };
      const several = { packageGlob: ['packages/kernel/src', 'packages/markdown/src/packages/*'] };
      // ACT
      const parsed = [one, several].map((raw) => parseVerifyConfig(raw, 'main').packageGlob);
      // ASSERT
      expect(parsed).toEqual([['packages/*/src'], ['packages/kernel/src', 'packages/markdown/src/packages/*']]);
    });

    it('reads the project values', () => {
      // ARRANGE
      // ACT
      const config = parseVerifyConfig(
        { baseBranch: 'develop', buildScript: 'build', buildGlobs: ['src/**'], testBudgetMilliseconds: 1_000 },
        'main',
      );
      // ASSERT
      expect(config).toMatchObject({
        baseBranch: 'develop',
        buildScript: 'build',
        buildGlobs: ['src/**'],
        testBudgetMilliseconds: 1_000,
      });
    });
  });
});

describe('failure cases', () => {
  describe('parseVerifyConfig', () => {
    it('rejects an extra step phase that is not a whole number from 1', () => {
      // ARRANGE
      const steps = [{ name: 'x', command: 'x', phase: 0 }];
      // ACT
      const actual = () => parseVerifyConfig({ extraVerifySteps: steps }, 'main');
      // ASSERT
      expect(actual).toThrow(/phase/);
    });

    it('rejects a hooks entry that is not a list of hook names', () => {
      // ARRANGE
      const entries = ['pre-commit', [1], ['Pre Commit'], ['']];
      // ACT
      const actual = entries.map((hooks) => () => parseVerifyConfig({ hooks }, 'main'));
      // ASSERT
      for (const parse of actual) expect(parse).toThrow(/hooks/);
    });

    it.each([
      ['an empty list', []],
      ['a glob that reaches into a file', 'src/**'],
      ['an absolute folder', '/src/packages/*'],
      ['a parent folder', '../packages/*'],
      ['a partial wildcard', 'src/pack*/*'],
      ['a non-string entry', [1]],
    ])('rejects a package glob that is %s', (_label, packageGlob) => {
      // ARRANGE
      // ACT
      const actual = () => parseVerifyConfig({ packageGlob }, 'main');
      // ASSERT
      expect(actual).toThrow(/packageGlob/);
    });

    it('rejects a mutation score above 100 percent', () => {
      // ARRANGE
      // ACT
      const actual = () => parseVerifyConfig({ mutationMinScore: 150 }, 'main');
      // ASSERT
      expect(actual).toThrow(/mutationMinScore/);
    });

    it.each([
      ['baseBranch', 1],
      ['baseBranch', ''],
      ['buildScript', 1],
      ['buildGlobs', 'src/**'],
      ['buildGlobs', [1]],
      ['docsGlobs', '**/*.md'],
      ['testBudgetMilliseconds', '3000'],
      ['testBudgetMilliseconds', 0],
      ['testBudgetMilliseconds', -1],
      ['testBudgetMilliseconds', Number.NaN],
      ['testBudgetMilliseconds', Number.POSITIVE_INFINITY],
      ['mutationMinScore', -5],
      ['mutationMinScore', '60'],
      ['mutationTimeBudgetSeconds', 0],
    ])('rejects %s set to %s instead of falling back to the default', (field, value) => {
      // ARRANGE
      const named = new RegExp(`harness\\.config\\.json: ${field} `);
      // ACT
      const actual = () => parseVerifyConfig({ [field]: value }, 'main');
      // ASSERT
      expect(actual).toThrow(named);
    });

    it.each([
      ['a list', []],
      ['a string', 'x'],
      ['null', null],
    ])('rejects a config that is %s, not an object', (_label, raw) => {
      // ARRANGE
      // ACT
      const actual = () => parseVerifyConfig(raw, 'main');
      // ASSERT
      expect(actual).toThrow(/harness\.config\.json: must be a JSON object/);
    });

    it('rejects a malformed extra step instead of dropping it', () => {
      // ARRANGE
      // ACT
      const actual = () => parseVerifyConfig({ extraVerifySteps: [{ name: 'x' }] }, 'main');
      // ASSERT
      expect(actual).toThrow(/extraVerifySteps\[0\]/);
      expect(() =>
        parseVerifyConfig({ extraVerifySteps: [{ name: 'x', command: 'y', plans: ['nope'] }] }, 'main'),
      ).toThrow(/plans/);
      expect(() =>
        parseVerifyConfig({ extraVerifySteps: [{ name: 'x', command: 'y', lane: 'slow' }] }, 'main'),
      ).toThrow(/lane/);
      expect(() => parseVerifyConfig({ extraVerifySteps: 'x' }, 'main')).toThrow(/list/);
    });
  });
});

describe('edge cases', () => {
  describe('parseVerifyConfig', () => {
    it('uses the detected base branch and the defaults for an empty config', () => {
      // ARRANGE
      // ACT
      const actual = parseVerifyConfig({}, 'trunk');
      // ASSERT
      expect(actual).toEqual({
        baseBranch: 'trunk',
        packageGlob: ['src/packages/*'],
        buildScript: null,
        buildGlobs: [],
        extraSteps: [],
        hooks: [],
        docsGlobs: [],
        testBudgetMilliseconds: 3_000,
        mutation: { minScore: 60, timeBudgetSeconds: 300 },
      });
    });

    it('reads a null build script as no build', () => {
      // ARRANGE
      // ACT
      const actual = parseVerifyConfig({ buildScript: null }, 'main').buildScript;
      // ASSERT
      expect(actual).toBeNull();
    });

    it('gives an extra step the verify and push plans and the code lane by default', () => {
      // ARRANGE
      // ACT
      const { extraSteps } = parseVerifyConfig({ extraVerifySteps: [{ name: 'spell', command: 'cspell' }] }, 'main');
      // ASSERT
      expect(extraSteps).toEqual([
        { name: 'spell', command: 'cspell', args: [], plans: ['all', 'push'], lane: 'code' },
      ]);
    });
  });
});
