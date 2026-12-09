import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findTraceUrl } from '../core/trace-link.ts';
import { CLIS } from '../core/types.ts';
import { agentFor } from './registry.ts';

const LIVE = process.env.EVALS_LIVE === '1';
const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;
const PHOENIX_URL = 'http://127.0.0.1:6006';
const SMOKE_FILE = '.scratch/smoke/ok.md';

function phoenixUrlIfUp(repoRoot: string): string | undefined {
  const script = path.join(repoRoot, 'evals/tracing/tracing.sh');
  const up = spawnSync('bash', [script, 'status'], { encoding: 'utf8' }).stdout.startsWith('up');
  return up ? PHOENIX_URL : undefined;
}

describe.runIf(LIVE)('live smoke: one tiny run per real CLI, opt in with EVALS_LIVE=1', () => {
  describe('success cases', () => {
    it.each(CLIS)(
      '%s answers one headless message, writes one file under .scratch and, with Phoenix up, leaves a trace',
      async (cli) => {
        // ARRANGE
        const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
        const phoenixUrl = phoenixUrlIfUp(repoRoot);
        const agent = agentFor(cli, {
          repoRoot,
          phoenixUrl,
          timeoutMilliseconds: FIVE_MINUTES_MILLISECONDS,
        });
        const testCase = {
          id: 'smoke',
          phase: 'none',
          source: '',
          message: `Write the single word ok into ${SMOKE_FILE}, then reply with the single word ok.`,
          checks: [],
        };
        const runId = crypto.randomUUID();

        // ACT
        const evidence = await agent.run({ skill: 'refine', testCase, ref: 'HEAD', runId });
        const trace = phoenixUrl === undefined ? undefined : await findTraceUrl(runId, { phoenixUrl });

        // ASSERT
        expect(evidence.exitCode).toBe(0);
        expect(evidence.output.toLowerCase()).toContain('ok');
        expect(evidence.files[SMOKE_FILE]?.toLowerCase()).toContain('ok');
        if (phoenixUrl !== undefined) expect(trace).toMatch(/\/traces\//);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });
});
