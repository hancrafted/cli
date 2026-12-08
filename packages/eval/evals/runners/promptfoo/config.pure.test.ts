import { describe, expect, it } from 'vitest';
import type { Suite } from '../../core/types.ts';
import { buildConfig, evalArgs } from './config.pure.ts';

const suite: Suite = {
  id: 'refine/calibration',
  skill: 'refine',
  cases: [
    {
      id: 'a',
      phase: 'calibration',
      source: 'idea: x',
      checks: [
        { id: 'one', grader: () => ({ pass: true, reason: '' }) },
        { id: 'two', grader: () => ({ pass: true, reason: '' }) },
      ],
    },
  ],
};

const plan = (cli: 'claude' | 'copilot', ref: string) => ({ suite, testCase: suite.cases[0], cli, ref });
const base = {
  providerScript: '/repo/evals/runners/promptfoo/provider.ts',
  scoringScript: '/repo/evals/runners/promptfoo/scoring.ts',
  repoRoot: '/repo',
  evalsRoot: '/repo/evals',
  runs: 3,
};

describe('buildConfig', () => {
  describe('success cases', () => {
    it('makes one provider per CLI and ref, labelled so refs sit side by side', () => {
      // ARRANGE
      const planned = [plan('claude', 'old'), plan('claude', 'new'), plan('copilot', 'old'), plan('copilot', 'new')];

      // ACT
      const config = buildConfig({ ...base, planned });

      // ASSERT
      expect(config.providers.map(({ label }) => label)).toEqual([
        'claude @ old',
        'claude @ new',
        'copilot @ old',
        'copilot @ new',
      ]);
    });

    it('passes each provider its CLI, ref, run count and roots', () => {
      // ARRANGE
      const planned = [plan('claude', 'old')];

      // ACT
      const [provider] = buildConfig({ ...base, planned }).providers;

      // ASSERT
      expect(provider.id).toBe('exec:node /repo/evals/runners/promptfoo/provider.ts');
      expect(provider.config).toMatchObject({
        cli: 'claude',
        ref: 'old',
        runs: 3,
        repoRoot: '/repo',
        evalsRoot: '/repo/evals',
      });
    });

    it('makes one test per case with two assertions per check', () => {
      // ARRANGE
      const planned = [plan('claude', 'old')];

      // ACT
      const [test] = buildConfig({ ...base, planned }).tests;

      // ASSERT
      expect(test.vars.target).toBe('refine/calibration:a');
      expect(test.assert.map(({ metric }) => metric)).toEqual(['one:pass@3', 'one:pass^3', 'two:pass@3', 'two:pass^3']);
    });

    it('scores each row without its skipped checks', () => {
      // ACT
      const [test] = buildConfig({ ...base, planned: [plan('claude', 'old')] }).tests;

      // ASSERT
      expect(test.assertScoringFunction).toBe('file:///repo/evals/runners/promptfoo/scoring.ts:scoreWithoutSkipped');
    });

    it('turns promptfoo caching off in the config', () => {
      // ACT
      const config = buildConfig({ ...base, planned: [plan('claude', 'old')] });

      // ASSERT
      expect(config.evaluateOptions.cache).toBe(false);
    });
  });

  describe('failure cases', () => {
    it('makes no provider and no test for an empty plan', () => {
      // ACT
      const config = buildConfig({ ...base, planned: [] });

      // ASSERT
      expect(config.providers).toEqual([]);
      expect(config.tests).toEqual([]);
    });
  });

  describe('edge cases', () => {
    it('forwards the tracing script and Phoenix URL only when tracing is on', () => {
      // ACT
      const traced = buildConfig({
        ...base,
        planned: [plan('claude', 'old')],
        tracing: { script: '/repo/evals/tracing/tracing.sh', phoenixUrl: 'http://127.0.0.1:6006' },
      });
      const plain = buildConfig({ ...base, planned: [plan('claude', 'old')] });

      // ASSERT
      expect(traced.providers[0].config).toMatchObject({
        tracingScript: '/repo/evals/tracing/tracing.sh',
        phoenixUrl: 'http://127.0.0.1:6006',
      });
      expect(plain.providers[0].config).not.toHaveProperty('tracingScript');
    });
  });
});

describe('evalArgs', () => {
  describe('success cases', () => {
    it('never uses the cache', () => {
      // ACT
      const args = evalArgs('/tmp/config.yaml', '/tmp/results.json');

      // ASSERT
      expect(args).toEqual(expect.arrayContaining(['--no-cache']));
      expect(args).toEqual(expect.arrayContaining(['-c', '/tmp/config.yaml', '-o', '/tmp/results.json']));
    });
  });

  describe('failure cases', () => {
    it('never shares results online', () => {
      // ACT
      const args = evalArgs('/tmp/c.yaml', '/tmp/r.json');

      // ASSERT
      expect(args).not.toContain('--share');
    });
  });

  describe('edge cases', () => {
    it('starts with the eval command', () => {
      // ACT
      const args = evalArgs('/tmp/c.yaml', '/tmp/r.json');

      // ASSERT
      expect(args[0]).toBe('eval');
    });
  });
});

describe('buildConfig with resolved refs and other run counts', () => {
  describe('edge cases', () => {
    it('labels a provider with the ref name and its short SHA', () => {
      // ARRANGE
      const sha = 'a639531aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
      const planned = [plan('claude', sha)];

      // ACT
      const [provider] = buildConfig({ ...base, planned, refNames: { [sha]: 'HEAD' } }).providers;

      // ASSERT
      expect(provider.label).toBe('claude @ HEAD (a639531)');
      expect(provider.config).toMatchObject({ ref: sha });
    });

    it('names the assertion metrics after the run count', () => {
      // ACT
      const [test] = buildConfig({ ...base, runs: 5, planned: [plan('claude', 'old')] }).tests;

      // ASSERT
      expect(test.assert.map(({ metric }) => metric)).toEqual(['one:pass@5', 'one:pass^5', 'two:pass@5', 'two:pass^5']);
    });

    it('forwards the run concurrency to the provider', () => {
      // ACT
      const [provider] = buildConfig({ ...base, concurrency: 2, planned: [plan('claude', 'old')] }).providers;

      // ASSERT
      expect(provider.config).toMatchObject({ concurrency: 2 });
    });
  });
});
