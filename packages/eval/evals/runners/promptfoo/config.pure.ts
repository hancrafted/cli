import type { PlannedRun } from '../../core/selection.pure.ts';
import type { Check, Cli } from '../../core/types.ts';
import { assertionExpression, metricKinds } from './report.pure.ts';

export interface ConfigInput {
  readonly planned: readonly PlannedRun[];
  readonly providerScript: string;
  /** The module whose `scoreWithoutSkipped` promptfoo uses to score each row. */
  readonly scoringScript: string;
  readonly repoRoot: string;
  readonly evalsRoot: string;
  readonly runs: number;
  /** How many runs of one case start at once. */
  readonly concurrency?: number;
  /** The name each resolved ref SHA was given, for the provider label. */
  readonly refNames?: Readonly<Record<string, string>>;
  readonly tracing?: { readonly script: string; readonly phoenixUrl: string };
}

interface ProviderEntry {
  readonly id: string;
  readonly label: string;
  readonly config: Record<string, unknown>;
}

interface Assertion {
  readonly type: 'javascript';
  readonly metric: string;
  readonly value: string;
}

interface TestEntry {
  readonly description: string;
  readonly vars: { readonly target: string };
  readonly assert: Assertion[];
  readonly assertScoringFunction: string;
}

export interface PromptfooConfig {
  readonly description: string;
  readonly prompts: string[];
  readonly providers: ProviderEntry[];
  readonly tests: TestEntry[];
  readonly evaluateOptions: { readonly cache: boolean; readonly maxConcurrency: number };
}

const unique = <T>(items: readonly T[], keyOf: (item: T) => string): T[] => [
  ...new Map(items.map((item) => [keyOf(item), item])).values(),
];

const assertionsFor = (check: Check, runs: number): Assertion[] =>
  metricKinds(runs).map((kind) => {
    const metric = `${check.id}:${kind}`;
    return { type: 'javascript', metric, value: assertionExpression(metric) };
  });

const SHORT_SHA = 7;

function labelFor(input: ConfigInput, cli: Cli, ref: string): string {
  const name = input.refNames?.[ref];
  return name === undefined ? `${cli} @ ${ref}` : `${cli} @ ${name} (${ref.slice(0, SHORT_SHA)})`;
}

function providerFor(input: ConfigInput, cli: Cli, ref: string): ProviderEntry {
  return {
    id: `exec:node ${input.providerScript}`,
    label: labelFor(input, cli, ref),
    config: {
      cli,
      ref,
      runs: input.runs,
      ...(input.concurrency === undefined ? {} : { concurrency: input.concurrency }),
      repoRoot: input.repoRoot,
      evalsRoot: input.evalsRoot,
      ...(input.tracing === undefined
        ? {}
        : { tracingScript: input.tracing.script, phoenixUrl: input.tracing.phoenixUrl }),
    },
  };
}

export function buildConfig(input: ConfigInput): PromptfooConfig {
  const providers = unique(input.planned, ({ cli, ref }) => `${cli} @ ${ref}`).map(({ cli, ref }) =>
    providerFor(input, cli, ref),
  );
  const tests = unique(input.planned, ({ suite, testCase }) => `${suite.id}:${testCase.id}`).map(
    ({ suite, testCase }) => ({
      description: `${suite.id}:${testCase.id} (${testCase.phase})`,
      vars: { target: `${suite.id}:${testCase.id}` },
      assert: testCase.checks.flatMap((check) => assertionsFor(check, input.runs)),
      assertScoringFunction: `file://${input.scoringScript}:scoreWithoutSkipped`,
    }),
  );
  return {
    description: 'Evals run through the runner-neutral core',
    prompts: ['{{target}}'],
    providers,
    tests,
    evaluateOptions: { cache: false, maxConcurrency: 2 },
  };
}

export const evalArgs = (configPath: string, resultsPath: string): string[] => [
  'eval',
  '-c',
  configPath,
  '--no-cache',
  '-o',
  resultsPath,
];
