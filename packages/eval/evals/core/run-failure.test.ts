import { describe, expect, it } from 'vitest';
import { outputLacks } from './graders.pure.ts';
import { runCase } from './run-case.ts';
import type { Agent, Case, RunEvidence } from './types.ts';

const evidenceOf = (runId: string, extra: Partial<RunEvidence> = {}): RunEvidence => ({
  runId,
  cli: 'claude',
  output: 'a normal reply',
  files: {},
  toolCalls: [],
  exitCode: 0,
  stderr: '',
  ...extra,
});

const caseOf = (): Case => ({
  id: 'a',
  phase: 'workflow',
  source: 'idea: x',
  checks: [{ id: 'no-recommendation', grader: outputLacks('Recommendation') }],
});

const ids = () => {
  let next = 0;
  return () => `run-${++next}`;
};

const agentOf = (run: Agent['run']): Agent => ({ cli: 'claude', run });

describe('runCase with failed runs', () => {
  describe('failure cases', () => {
    it('fails a negative check on a run that exited non-zero, even with an output that lacks the text', async () => {
      // ARRANGE
      const agent = agentOf(async ({ runId }) => evidenceOf(runId, { exitCode: 3 }));

      // ACT
      const result = await runCase(caseOf(), { skill: 'refine', agent, ref: 'r', runs: 1, newRunId: ids() });

      // ASSERT
      expect(result.records[0].grades['no-recommendation']).toEqual({ pass: false, reason: 'run failed: exit 3' });
    });

    it('fails every check on a timed-out run and says so', async () => {
      // ARRANGE
      const agent = agentOf(async ({ runId }) => evidenceOf(runId, { exitCode: -1, timedOut: true, output: '' }));

      // ACT
      const result = await runCase(caseOf(), { skill: 'refine', agent, ref: 'r', runs: 1, newRunId: ids() });

      // ASSERT
      expect(result.records[0].grades['no-recommendation']).toEqual({ pass: false, reason: 'run failed: timed out' });
    });

    it('fails every check on a run with an empty output', async () => {
      // ARRANGE
      const agent = agentOf(async ({ runId }) => evidenceOf(runId, { output: '  \n' }));

      // ACT
      const result = await runCase(caseOf(), { skill: 'refine', agent, ref: 'r', runs: 1, newRunId: ids() });

      // ASSERT
      expect(result.records[0].grades['no-recommendation']).toEqual({
        pass: false,
        reason: 'run failed: empty output',
      });
    });

    it('records a run whose agent throws as a failed run and keeps the other runs', async () => {
      // ARRANGE
      let calls = 0;
      const agent = agentOf(async ({ runId }) => {
        if (++calls === 2) throw new Error('cannot create workspace');
        return evidenceOf(runId);
      });

      // ACT
      const result = await runCase(caseOf(), { skill: 'refine', agent, ref: 'r', runs: 3, newRunId: ids() });

      // ASSERT
      expect(result.records.map(({ grades }) => grades['no-recommendation'].pass)).toEqual([true, false, true]);
      expect(result.records[1].grades['no-recommendation'].reason).toBe('run failed: cannot create workspace');
    });
  });

  describe('success cases', () => {
    it('still grades a clean run normally', async () => {
      // ARRANGE
      const agent = agentOf(async ({ runId }) => evidenceOf(runId));

      // ACT
      const result = await runCase(caseOf(), { skill: 'refine', agent, ref: 'r', runs: 1, newRunId: ids() });

      // ASSERT
      expect(result.records[0].grades['no-recommendation'].pass).toBe(true);
    });
  });
});

describe('runCase concurrency', () => {
  describe('edge cases', () => {
    function counting(): { agent: Agent; peak: () => number } {
      let active = 0;
      let peak = 0;
      const agent = agentOf(async ({ runId }) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 10));
        active--;
        return evidenceOf(runId);
      });
      return { agent, peak: () => peak };
    }

    it('runs one run at a time by default', async () => {
      // ARRANGE
      const { agent, peak } = counting();

      // ACT
      await runCase(caseOf(), { skill: 'refine', agent, ref: 'r', runs: 3, newRunId: ids() });

      // ASSERT
      expect(peak()).toBe(1);
    });

    it('runs up to the asked concurrency at once', async () => {
      // ARRANGE
      const { agent, peak } = counting();

      // ACT
      await runCase(caseOf(), { skill: 'refine', agent, ref: 'r', runs: 4, concurrency: 2, newRunId: ids() });

      // ASSERT
      expect(peak()).toBe(2);
    });
  });
});
