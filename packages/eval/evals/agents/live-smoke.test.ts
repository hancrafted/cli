import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { CLIS } from '../core/types.ts';
import { agentFor } from './registry.ts';

const LIVE = process.env.EVALS_LIVE === '1';
const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;

describe.runIf(LIVE)('live smoke: one tiny run per real CLI, opt in with EVALS_LIVE=1', () => {
  describe('success cases', () => {
    it.each(CLIS)(
      '%s answers one headless message in a throwaway workspace',
      async (cli) => {
        // ARRANGE
        const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
        const agent = agentFor(cli, { repoRoot, timeoutMilliseconds: FIVE_MINUTES_MILLISECONDS });
        const testCase = {
          id: 'smoke',
          phase: 'none',
          source: '',
          message: 'Reply with the single word ok.',
          checks: [],
        };

        // ACT
        const evidence = await agent.run({ skill: 'refine', testCase, ref: 'HEAD', runId: crypto.randomUUID() });

        // ASSERT
        expect(evidence.exitCode).toBe(0);
        expect(evidence.output.toLowerCase()).toContain('ok');
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });
});
