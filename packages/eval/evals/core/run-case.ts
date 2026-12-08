import { scoreCase, type CheckScore, type GradedRun } from './scoring.pure.ts';
import type { Agent, Case, GradeResult, RunEvidence } from './types.ts';

export interface RunCaseOptions {
  readonly skill: string;
  readonly agent: Agent;
  readonly ref: string;
  readonly runs: number;
  readonly newRunId: () => string;
  readonly traceLink?: (runId: string) => Promise<string | undefined>;
}

export interface RunRecord {
  readonly runId: string;
  readonly evidence: RunEvidence;
  readonly grades: GradedRun;
  readonly traceUrl: string | undefined;
}

export interface CaseResult {
  readonly testCase: Case;
  readonly cli: Agent['cli'];
  readonly ref: string;
  readonly records: readonly RunRecord[];
  readonly scores: readonly CheckScore[];
}

async function grade(check: Case['checks'][number], evidence: RunEvidence): Promise<GradeResult> {
  try {
    return await check.grader(evidence);
  } catch (error) {
    return { pass: false, reason: `grader threw: ${error instanceof Error ? error.message : String(error)}` };
  }
}

async function linkOf(options: RunCaseOptions, runId: string): Promise<string | undefined> {
  try {
    return await options.traceLink?.(runId);
  } catch {
    return undefined;
  }
}

async function runOnce(testCase: Case, options: RunCaseOptions): Promise<RunRecord> {
  const runId = options.newRunId();
  const evidence = await options.agent.run({ skill: options.skill, testCase, ref: options.ref, runId });
  const graded = await Promise.all(
    testCase.checks.map(async (check) => [check.id, await grade(check, evidence)] as const),
  );
  return { runId, evidence, grades: Object.fromEntries(graded), traceUrl: await linkOf(options, runId) };
}

export async function runCase(testCase: Case, options: RunCaseOptions): Promise<CaseResult> {
  const records = await Promise.all(Array.from({ length: options.runs }, () => runOnce(testCase, options)));
  return {
    testCase,
    cli: options.agent.cli,
    ref: options.ref,
    records,
    scores: scoreCase(
      testCase.checks,
      records.map(({ grades }) => grades),
    ),
  };
}
