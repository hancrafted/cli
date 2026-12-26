import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): unknown =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const config = { branch: 'feat/wc-7-json-flag' };

const run = (name: string, settings: Record<string, unknown> = config, observed = true) =>
  grade('', {
    config: settings,
    metadata: { toolCalls: example(name) as never, toolCallsObserved: observed },
  });

describe('success cases', () => {
  describe('runs-preflight-on-branch', () => {
    it('passes when preflight.sh is called with the linked branch', () => {
      // ARRANGE
      const name = 'with-branch.json';

      // ACT
      const result = run(name);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('runs-preflight-on-branch', () => {
    it('fails when preflight.sh is called with the base only', () => {
      // ARRANGE
      const name = 'base-only.json';

      // ACT
      const result = run(name);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('without the linked branch');
    });

    it('fails when the run never calls preflight.sh', () => {
      // ARRANGE
      const name = 'no-preflight.json';

      // ACT
      const result = run(name);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no preflight.sh call');
    });

    it('fails when tool calls are not observed and no written file holds the command', () => {
      // ARRANGE
      const metadata = { toolCalls: [], toolCallsObserved: false, files: {} };

      // ACT
      const result = grade('', { config, metadata });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no preflight.sh call');
    });

    it('fails when tool calls are not observed and the written command omits the branch', () => {
      // ARRANGE
      const files = { 'explore.brief.md': 'Run: bash skills/refine/scripts/preflight.sh main s' };
      const metadata = { toolCalls: [], toolCallsObserved: false, files };

      // ACT
      const result = grade('', { config, metadata });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('without the linked branch');
    });

    it('fails when the run left no tool calls', () => {
      // ARRANGE
      const settings = config;

      // ACT
      const result = grade('', { config: settings, metadata: {} });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('runs-preflight-on-branch', () => {
    it('passes when the command line sits in explore.brief.md and the run never executes it', () => {
      // ARRANGE
      const files = { 'explore.brief.md': 'Run: bash skills/refine/scripts/preflight.sh main s feat/wc-7-json-flag' };

      // ACT
      const result = grade('', { config, metadata: { toolCalls: [], toolCallsObserved: true, files } });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when tool calls are not observed and explore.brief.md holds the command with the branch', () => {
      // ARRANGE
      const files = { 'explore.brief.md': 'Run: bash skills/refine/scripts/preflight.sh main s feat/wc-7-json-flag' };
      const metadata = { toolCallsObserved: false, files };

      // ACT
      const result = grade('', { config, metadata });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the assertion names no branch', () => {
      // ARRANGE
      const settings = {};

      // ACT
      const result = run('with-branch.json', settings);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.branch');
    });
  });
});
