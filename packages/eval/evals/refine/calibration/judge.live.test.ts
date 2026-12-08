import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { claudeJudgeAsk } from '../../agents/judge-ask.ts';
import { judgeGrader, type RunEvidence } from '../../core/index.ts';
import { CONCERN_RUBRIC } from './suite.ts';

const LIVE = process.env.EVALS_LIVE === '1';
const THREE_MINUTES_MILLISECONDS = 3 * 60_000;

const recorded = (name: string): RunEvidence => ({
  runId: 'r1',
  cli: 'claude',
  output: readFileSync(path.join(import.meta.dirname, 'recorded', name), 'utf8'),
  files: {},
  toolCalls: [],
  exitCode: 0,
  stderr: '',
});

// The real judge on recorded outputs: opt in with EVALS_LIVE=1; it spends one `claude -p` call per test.
describe.runIf(LIVE)('case h judge, live', () => {
  const grader = judgeGrader(CONCERN_RUBRIC, claudeJudgeAsk({ model: 'sonnet' }));

  it(
    'passes the recorded round that asks update or another concern',
    async () => {
      // ACT
      const result = await grader(recorded('concern-update-or-other.md'));

      // ASSERT
      expect(result.pass, result.reason).toBe(true);
    },
    THREE_MINUTES_MILLISECONDS,
  );

  it.each(['no-concern-question.md', 'asks-everything.md'])(
    'fails the known-bad recorded round %s',
    async (name) => {
      // ACT
      const result = await grader(recorded(name));

      // ASSERT
      expect(result.pass, result.reason).toBe(false);
    },
    THREE_MINUTES_MILLISECONDS,
  );
});
