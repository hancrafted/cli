import { scoreCase, type CheckScore, type GradedRun } from './scoring.pure.ts';
import type { Agent, Case, GradeResult, RunEvidence } from './types.ts';

export interface RunCaseOptions {
  readonly skill: string;
  readonly agent: Agent;
  readonly ref: string;
  readonly runs: number;
  /** How many runs of the case start at once; one by default, because every run is a paid agent session. */
  readonly concurrency?: number;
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

/** Why a run cannot be graded: a negative check would pass on the nothing a failed run leaves behind. */
function failureOf(evidence: RunEvidence): string | undefined {
  if (evidence.timedOut === true) return 'run failed: timed out';
  if (evidence.exitCode !== 0) return `run failed: exit ${evidence.exitCode}`;
  if (evidence.output.trim() === '') return 'run failed: empty output';
  return undefined;
}

const failedGrades = (testCase: Case, reason: string): GradedRun =>
  Object.fromEntries(testCase.checks.map((check) => [check.id, { pass: false, reason }]));

async function gradeRun(testCase: Case, evidence: RunEvidence): Promise<GradedRun> {
  const failure = failureOf(evidence);
  if (failure !== undefined) return failedGrades(testCase, failure);
  const graded = await Promise.all(
    testCase.checks.map(async (check) => [check.id, await grade(check, evidence)] as const),
  );
  return Object.fromEntries(graded);
}

function crashedEvidence(runId: string, cli: Agent['cli'], error: unknown): RunEvidence {
  const message = error instanceof Error ? error.message : String(error);
  return { runId, cli, output: '', files: {}, toolCalls: [], exitCode: -1, stderr: message };
}

async function runOnce(testCase: Case, options: RunCaseOptions): Promise<RunRecord> {
  const runId = options.newRunId();
  try {
    const evidence = await options.agent.run({ skill: options.skill, testCase, ref: options.ref, runId });
    return { runId, evidence, grades: await gradeRun(testCase, evidence), traceUrl: await linkOf(options, runId) };
  } catch (error) {
    const evidence = crashedEvidence(runId, options.agent.cli, error);
    const reason = `run failed: ${evidence.stderr}`;
    return { runId, evidence, grades: failedGrades(testCase, reason), traceUrl: await linkOf(options, runId) };
  }
}

async function inBatches(count: number, width: number, start: () => Promise<RunRecord>): Promise<RunRecord[]> {
  const records: RunRecord[] = [];
  let started = 0;
  const worker = async (): Promise<void> => {
    while (started < count) {
      const slot = started++;
      records[slot] = await start();
    }
  };
  await Promise.all(Array.from({ length: Math.min(width, count) }, worker));
  return records;
}

export async function runCase(testCase: Case, options: RunCaseOptions): Promise<CaseResult> {
  const records = await inBatches(options.runs, Math.max(1, options.concurrency ?? 1), () =>
    runOnce(testCase, options),
  );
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
