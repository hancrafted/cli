import { describe, expect, it } from 'vitest';
import { runCase } from './run-case.ts';
import type { Agent, Case, RunEvidence } from './types.ts';

const evidenceOf = (runId: string, output: string): RunEvidence => ({
  runId,
  cli: 'claude',
  output,
  files: {},
  toolCalls: [],
  exitCode: 0,
  stderr: '',
});

function agentReplying(outputs: string[]): { agent: Agent; requests: string[] } {
  const requests: string[] = [];
  const agent: Agent = {
    cli: 'claude',
    async run(request) {
      requests.push(request.runId);
      return evidenceOf(request.runId, outputs[requests.length - 1] ?? '');
    },
  };
  return { agent, requests };
}

const caseOf = (): Case => ({
  id: 'a',
  phase: 'calibration',
  source: 'idea: x',
  checks: [
    { id: 'asks-concern', grader: ({ output }) => ({ pass: output.includes('concern'), reason: `saw ${output}` }) },
    {
      id: 'throws',
      grader: () => {
        throw new Error('grader bug');
      },
    },
  ],
});

const ids = () => {
  let next = 0;
  return () => `run-${++next}`;
};

describe('runCase through the core, with no runner', () => {
  describe('success cases', () => {
    it('runs the case three times, grades each run and scores each check', async () => {
      // ARRANGE
      const { agent, requests } = agentReplying(['concern?', 'nothing', 'concern again']);

      // ACT
      const result = await runCase(caseOf(), { skill: 'refine', agent, ref: 'main', runs: 3, newRunId: ids() });

      // ASSERT
      expect(requests).toEqual(['run-1', 'run-2', 'run-3']);
      expect(result.scores.find(({ id }) => id === 'asks-concern')).toMatchObject({
        passes: 2,
        passAtK: true,
        passCaretK: false,
      });
    });

    it('records the run id and trace link of each run', async () => {
      // ARRANGE
      const { agent } = agentReplying(['concern']);

      // ACT
      const result = await runCase(caseOf(), {
        skill: 'refine',
        agent,
        ref: 'main',
        runs: 1,
        newRunId: ids(),
        traceLink: async (runId) => `http://trace/${runId}`,
      });

      // ASSERT
      expect(result.records.map(({ runId, traceUrl }) => [runId, traceUrl])).toEqual([['run-1', 'http://trace/run-1']]);
    });
  });

  describe('failure cases', () => {
    it('turns a throwing grader into a failed check with its message instead of aborting', async () => {
      // ARRANGE
      const { agent } = agentReplying(['concern']);

      // ACT
      const result = await runCase(caseOf(), { skill: 'refine', agent, ref: 'main', runs: 1, newRunId: ids() });

      // ASSERT
      expect(result.records[0].grades.throws).toEqual({ pass: false, reason: 'grader threw: grader bug' });
    });

    it('records an agent failure as a failed run that names the error', async () => {
      // ARRANGE
      const agent: Agent = {
        cli: 'claude',
        async run() {
          throw new Error('spawn claude ENOENT');
        },
      };

      // ACT
      const result = await runCase(caseOf(), { skill: 'refine', agent, ref: 'main', runs: 1, newRunId: ids() });

      // ASSERT
      expect(result.records[0].grades['asks-concern']).toEqual({
        pass: false,
        reason: 'run failed: spawn claude ENOENT',
      });
    });
  });

  describe('edge cases', () => {
    it('still returns the run when the trace lookup fails', async () => {
      // ARRANGE
      const { agent } = agentReplying(['concern']);

      // ACT
      const result = await runCase(caseOf(), {
        skill: 'refine',
        agent,
        ref: 'main',
        runs: 1,
        newRunId: ids(),
        traceLink: async () => {
          throw new Error('phoenix down');
        },
      });

      // ASSERT
      expect(result.records[0].traceUrl).toBeUndefined();
    });
  });
});
