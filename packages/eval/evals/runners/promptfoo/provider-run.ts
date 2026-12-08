import { randomUUID } from 'node:crypto';
import { agentFor } from '../../agents/registry.ts';
import { isRecord } from '../../core/guards.pure.ts';
import { runCase } from '../../core/run-case.ts';
import { discoverSuites } from '../../core/suites.ts';
import { findTraceUrl } from '../../core/trace-link.ts';
import { isCli, type Case, type Cli } from '../../core/types.ts';
import { renderReport } from './report.pure.ts';

export interface ProviderConfig {
  readonly cli: Cli;
  readonly ref: string;
  readonly runs: number;
  readonly concurrency?: number;
  readonly repoRoot: string;
  readonly evalsRoot: string;
  readonly tracingScript?: string;
  readonly phoenixUrl?: string;
  readonly model?: string;
}

const isProviderConfig = (value: unknown): value is ProviderConfig =>
  isRecord(value) &&
  isCli(value.cli) &&
  typeof value.ref === 'string' &&
  typeof value.runs === 'number' &&
  typeof value.repoRoot === 'string' &&
  typeof value.evalsRoot === 'string';

export function parseConfig(value: unknown): ProviderConfig {
  if (isProviderConfig(value)) return value;
  throw new Error('provider config needs cli, ref, runs, repoRoot and evalsRoot');
}

async function findCase(target: string, evalsRoot: string) {
  const split = target.lastIndexOf(':');
  const suites = await discoverSuites(evalsRoot);
  const suite = suites.find(({ id }) => id === target.slice(0, split));
  const testCase = suite?.cases.find(({ id }) => id === target.slice(split + 1));
  if (suite === undefined || testCase === undefined) throw new Error(`no case "${target}" under ${evalsRoot}`);
  return { suite, testCase };
}

const isExcluded = (testCase: Case, cli: Cli): boolean => testCase.clis !== undefined && !testCase.clis.includes(cli);

/** A column whose CLI the case excludes: no run starts, and every check reports skipped. */
function skippedReport(target: string, testCase: Case, config: ProviderConfig): string {
  const reason = `the case applies only to ${(testCase.clis ?? []).join(', ')}, not ${config.cli}`;
  return renderReport({
    label: target,
    cli: config.cli,
    ref: config.ref,
    runs: [],
    plannedRuns: config.runs,
    scores: testCase.checks.map((check) => ({
      id: check.id,
      informational: check.informational ?? false,
      skipped: true,
      runs: 0,
      passes: 0,
      passAtK: false,
      passCaretK: false,
      reasons: [reason],
    })),
  });
}

export async function runProvider(target: string, config: ProviderConfig): Promise<string> {
  const { suite, testCase } = await findCase(target, config.evalsRoot);
  if (isExcluded(testCase, config.cli)) return skippedReport(target, testCase, config);
  const agent = agentFor(config.cli, {
    repoRoot: config.repoRoot,
    tracingScript: config.tracingScript,
    model: config.model,
  });
  const phoenixUrl = config.phoenixUrl;
  const result = await runCase(testCase, {
    skill: suite.skill,
    agent,
    ref: config.ref,
    runs: config.runs,
    concurrency: config.concurrency,
    newRunId: randomUUID,
    traceLink: phoenixUrl === undefined ? undefined : (runId) => findTraceUrl(runId, { phoenixUrl }),
  });
  return renderReport({
    label: target,
    cli: config.cli,
    ref: config.ref,
    runs: result.records.map(({ runId, evidence, traceUrl }) => ({ runId, exitCode: evidence.exitCode, traceUrl })),
    scores: result.scores,
  });
}
