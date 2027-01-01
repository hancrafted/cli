import { describe, expect, it } from 'vitest';

import type { Changes, Plan, VerifyConfig } from './plan.types.ts';
import { planFor } from './plans.pure.ts';

const config: VerifyConfig = {
  baseBranch: 'main',
  buildScript: null,
  buildGlobs: [],
  extraSteps: [],
  hooks: [],
  docsGlobs: ['**/*.md'],
  testBudgetMilliseconds: 3_000,
  mutation: { minScore: 60, timeBudgetSeconds: 300 },
};

const staged = (paths: string[]): Changes => ({ kind: 'staged', paths });
const sinceBase = (paths: string[], mergeBase: string | null, pushedRefs: string[] = []): Changes => ({
  kind: 'sinceBase',
  mergeBase,
  paths,
  pushedRefs,
});

const names = (plan: Plan): string[][] => plan.phases.map((phase) => phase.map((step) => step.name));

describe('success cases', () => {
  describe('planFor', () => {
    it('quick is lint, format, typecheck and the changed tests in one phase, with no preflight', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('quick', config);
      // ASSERT
      expect(names(plan)).toEqual([['lint', 'format', 'typecheck', 'test']]);
      expect(plan.preflight).toBe(false);
      expect(plan.phases[0]?.at(-1)?.args).toEqual(['run', '--changed']);
    });

    it('commit stages the autofix first, then checks, with the changed tests', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('commit', config);
      // ASSERT
      expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs', 'typecheck', 'test']]);
      expect(plan.preflight).toBe(true);
    });

    it('verify runs the cheap governance checks first, then lint, types, the whole suite, knip and boundaries', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('all', config);
      // ASSERT
      expect(names(plan)).toEqual([
        ['archgate', 'docs', 'format'],
        ['lint', 'typecheck', 'test', 'knip', 'boundaries'],
      ]);
      expect(plan.phases[1]?.find((step) => step.name === 'test')?.args).toEqual(['run']);
    });
  });

  describe('archgate failure hint', () => {
    it('points a failed archgate step at the ADR the rule names', () => {
      // ARRANGE
      const hints = (['commit', 'all'] as const).map(
        (name) =>
          planFor(name, config)
            .plan.phases.flat()
            .find((step) => step.name === 'archgate')?.failureHint,
      );
      // ACT
      const actual = hints.map((hint) => hint?.includes('.archgate/adrs/'));
      // ASSERT
      expect(actual).toEqual([true, true]);
    });
  });

  describe('archgate scope', () => {
    it('all, push and static check every ADR and commit checks the ADRs a changed file triggers', () => {
      // ARRANGE
      const archgateArgs = (name: 'commit' | 'all' | 'push' | 'static') =>
        planFor(name, config)
          .plan.phases.flat()
          .find((step) => step.name === 'archgate')?.args;
      // ACT
      const actual = (['commit', 'all', 'push', 'static'] as const).map(archgateArgs);
      // ASSERT
      const everyAdr = ['check', '--base', 'refs/hancrafted/no-base', '--output', 'console'];
      expect(actual).toEqual([['check', '--output', 'console'], everyAdr, everyAdr, everyAdr]);
    });
  });

  describe('test budget', () => {
    it('is a warning in the plans a developer runs and a failure in the CI plans', () => {
      // ARRANGE
      const local = ['quick', 'commit', 'all', 'push'] as const;
      const continuousIntegration = ['static', 'unit', 'slow', 'nightly', 'build', 'acceptance'] as const;
      // ACT
      const actual = [...local, ...continuousIntegration].map((name) => planFor(name, config).plan.audience);
      // ASSERT
      expect(actual).toEqual(['developer', 'developer', 'developer', 'developer', 'ci', 'ci', 'ci', 'ci', 'ci', 'ci']);
    });
  });

  describe('CI plans', () => {
    it('unit is the whole fast suite alone', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('unit', config);
      // ASSERT
      expect(names(plan)).toEqual([['test']]);
      expect(plan.phases[0]?.[0]?.args).toEqual(['run']);
    });
  });

  describe('CI plans', () => {
    it('build runs the build script, then the build-lane tests', () => {
      // ARRANGE
      const withBuild = { ...config, buildScript: 'build' };
      // ACT
      const { plan } = planFor('build', withBuild);
      // ASSERT
      expect(names(plan)).toEqual([['build'], ['build-tests']]);
      expect(plan.phases[0]?.[0]?.args).toEqual(['run', '-s', 'build']);
    });
  });

  describe('docs-only lanes', () => {
    it('commit runs the docs lane and the staged autofix only', () => {
      // ARRANGE
      // ACT
      const { plan, notes } = planFor('commit', config, staged(['README.md', 'docs/a.md']));
      // ASSERT
      expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs']]);
      expect(notes).toContain('docs-only change: running the docs lane only');
    });

    it('push runs the docs lane only and skips slow, mutation and build', () => {
      // ARRANGE
      const withBuild = { ...config, buildScript: 'build' };
      // ACT
      const { plan } = planFor('push', withBuild, sinceBase(['README.md'], 'abc', ['refs/heads/main']));
      // ASSERT
      expect(names(plan)).toEqual([['archgate', 'docs', 'format']]);
    });

    it('push runs every lane for a Markdown change outside the docs globs, since tests may read it', () => {
      // ARRANGE
      const docsOutsidePackages = { ...config, docsGlobs: ['docs/**/*.md'] };
      // ACT
      const { plan, notes } = planFor(
        'push',
        docsOutsidePackages,
        sinceBase(['packages/adr/packs/adrs/HCODE-003-comments.md'], 'abc'),
      );
      // ASSERT
      expect(names(plan).flat()).toContain('test');
      expect(notes).not.toContain('docs-only change: running the docs lane only');
    });

    it('a mixed change set runs every lane', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('commit', config, staged(['README.md', 'src/a.ts']));
      // ASSERT
      expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs', 'typecheck', 'test']]);
    });

    it('static runs the docs lane only, unit and build run nothing', () => {
      // ARRANGE
      const withBuild = { ...config, buildScript: 'build' };
      const changes = sinceBase(['README.md', 'docs/a.md'], 'abc');
      // ACT
      const actual = (['static', 'unit', 'build'] as const).map((name) => planFor(name, withBuild, changes));
      // ASSERT
      expect(actual.map(({ plan }) => names(plan))).toEqual([[['archgate', 'docs', 'format']], [], []]);
      for (const { notes } of actual) expect(notes).toContain('docs-only change: running the docs lane only');
    });
  });

  describe('push plan slow lane', () => {
    it('limits the slow lane to the changes since the merge-base', () => {
      // ARRANGE
      const changes = sinceBase(['src/a.ts'], 'abc123');
      // ACT
      const { plan } = planFor('push', config, changes);
      // ASSERT
      const slow = plan.phases.flat().find((step) => step.name === 'slow');
      expect(slow?.args).toEqual([
        'run',
        '--config',
        'vitest.slow.config.ts',
        '--changed',
        'abc123',
        '--passWithNoTests',
      ]);
      expect(slow?.requires).toEqual({ file: 'vitest.slow.config.ts' });
    });

    it('runs the whole slow lane, which may be empty, and says so when there is no merge-base', () => {
      // ARRANGE
      // ACT
      const { plan, notes } = planFor('push', config, sinceBase([], null));
      // ASSERT
      expect(plan.phases.flat().find((step) => step.name === 'slow')?.args).toEqual([
        'run',
        '--config',
        'vitest.slow.config.ts',
        '--passWithNoTests',
      ]);
      expect(notes).toContain(
        'no merge-base with main (no origin/main or main ref in this checkout, or no shared history): running the whole slow lane',
      );
    });
  });

  describe('push plan build', () => {
    const withBuild = { ...config, buildScript: 'build', buildGlobs: ['src/**'] };

    const buildOf = (plan: Plan): boolean => plan.phases.flat().some((step) => step.name === 'build');

    it('builds when there is no merge-base', () => {
      // ARRANGE
      // ACT
      const actual = buildOf(planFor('push', withBuild, sinceBase([], null)).plan);
      // ASSERT
      expect(actual).toBe(true);
    });
  });

  describe('extra steps', () => {
    const extra = {
      ...config,
      extraSteps: [{ name: 'spell', command: 'cspell', args: ['.'], plans: ['all' as const], lane: 'code' as const }],
    };

    it('joins the last phase of the plans it names', () => {
      // ARRANGE
      // ACT
      const actual = names(planFor('all', extra).plan)[1];
      // ASSERT
      expect(actual).toContain('spell');
      expect(names(planFor('quick', extra).plan).flat()).not.toContain('spell');
    });

    it('carries the files an extra step declares it writes onto its plan step', () => {
      // ARRANGE
      const built = { ...config, extraSteps: [{ ...extra.extraSteps[0], outputs: ['dist/app'] }] };
      // ACT
      const actual = planFor('all', built)
        .plan.phases.flat()
        .find((step) => step.name === 'spell');
      // ASSERT
      expect(actual?.outputs).toEqual(['dist/app']);
    });

    it('carries showOutput onto the plan step, so a passing step prints its output', () => {
      // ARRANGE
      const built = { ...config, extraSteps: [{ ...extra.extraSteps[0], showOutput: true as const }] };
      // ACT
      const actual = planFor('all', built)
        .plan.phases.flat()
        .find((step) => step.name === 'spell');
      // ASSERT
      expect(actual?.showOutput).toBe(true);
    });

    it('runs in the phase it names, appending phases when it names a later one', () => {
      // ARRANGE
      const later = {
        ...config,
        extraSteps: [
          { name: 'first', command: 'a', args: [], plans: ['all' as const], lane: 'code' as const, phase: 1 },
          { name: 'build', command: 'b', args: [], plans: ['all' as const], lane: 'code' as const, phase: 3 },
          { name: 'check', command: 'c', args: [], plans: ['all' as const], lane: 'code' as const, phase: 4 },
        ],
      };
      // ACT
      const actual = names(planFor('all', later).plan);
      // ASSERT
      expect(actual).toEqual([
        ['archgate', 'docs', 'format', 'first'],
        ['lint', 'typecheck', 'test', 'knip', 'boundaries'],
        ['build'],
        ['check'],
      ]);
    });

    it('is dropped with its lane on a docs-only change', () => {
      // ARRANGE
      // ACT
      const docsExtra = { ...extra, extraSteps: [{ ...extra.extraSteps[0], plans: ['commit' as const] }] };
      // ASSERT
      expect(names(planFor('commit', docsExtra, staged(['a.md'])).plan).flat()).not.toContain('spell');
    });
  });
});

describe('edge cases', () => {
  describe('CI plans', () => {
    it('static is the verify checks without any test, and runs no preflight', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('static', config);
      // ASSERT
      expect(names(plan)).toEqual([
        ['archgate', 'docs', 'format'],
        ['lint', 'typecheck', 'knip', 'boundaries'],
      ]);
      expect(plan.preflight).toBe(false);
    });

    it('nightly runs the whole slow lane, which may be empty, beside the fast suite for the budget', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('nightly', config);
      // ASSERT
      expect(names(plan)).toEqual([['slow', 'test']]);
      expect(plan.phases[0]?.[0]?.args).toEqual(['run', '--config', 'vitest.slow.config.ts', '--passWithNoTests']);
    });
  });

  describe('push plan slow lane', () => {
    it('keeps the mutation lane as an advisory Step that needs a test:mutation script', () => {
      // ARRANGE
      const changes = sinceBase(['src/a.ts'], 'abc');
      // ACT
      const { plan } = planFor('push', config, changes);
      // ASSERT
      const mutation = plan.phases.flat().find((step) => step.lane === 'mutation');
      expect(mutation?.requires).toEqual({ script: 'test:mutation' });
      expect(mutation?.showOutput).toBe(true);
    });
  });

  describe('push plan build', () => {
    const withBuild = { ...config, buildScript: 'build', buildGlobs: ['src/**'] };

    const buildOf = (plan: Plan): boolean => plan.phases.flat().some((step) => step.name === 'build');

    it('builds on a push to the default branch', () => {
      // ARRANGE
      // ACT
      const { plan, notes } = planFor('push', withBuild, sinceBase(['x.ts'], 'abc', ['refs/heads/main']));
      // ASSERT
      expect(buildOf(plan)).toBe(true);
      expect(notes).toContain('push to main: building');
    });

    it('runs the build tests in a phase after the build', () => {
      // ARRANGE
      const inputs = sinceBase(['src/a.ts'], 'abc');
      // ACT
      const { plan } = planFor('push', withBuild, inputs);
      // ASSERT
      const order = plan.phases.flat().map((step) => step.name);
      expect(order.indexOf('build-tests')).toBe(order.indexOf('build') + 1);
      expect(plan.phases.at(-1)?.[0]?.args).toEqual(['run', '--config', 'vitest.build.config.ts', '--passWithNoTests']);
    });

    it('builds when a build input changed, skips when none did', () => {
      // ARRANGE
      // ACT
      const actual = buildOf(planFor('push', withBuild, sinceBase(['src/a.ts'], 'abc')).plan);
      // ASSERT
      expect(actual).toBe(true);
      const skipped = planFor('push', withBuild, sinceBase(['scripts/a.ts'], 'abc'));
      expect(buildOf(skipped.plan)).toBe(false);
      expect(skipped.notes).toContain('no build input changed since abc: skipping the build');
    });
  });
});

describe('failure cases', () => {
  describe('push plan build', () => {
    const buildOf = (plan: Plan): boolean => plan.phases.flat().some((step) => step.name === 'build');

    it('never runs build tests without a build', () => {
      // ARRANGE
      const inputs = sinceBase(['src/a.ts'], null);
      // ACT
      const { plan } = planFor('push', config, inputs);
      // ASSERT
      expect(plan.phases.flat().map((step) => step.name)).not.toContain('build-tests');
    });

    it('the CI build plan runs no build tests without a build script', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('build', config);
      // ASSERT
      expect(names(plan)).toEqual([]);
    });

    it('never builds without a build script', () => {
      // ARRANGE
      // ACT
      const actual = buildOf(planFor('push', config, sinceBase(['src/a.ts'], null)).plan);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
