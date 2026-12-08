import type { PlannedRun } from '../../core/selection.pure.ts';
import type { Check, Cli } from '../../core/types.ts';
import { assertionExpression } from './report.pure.ts';

export interface ConfigInput {
  readonly planned: readonly PlannedRun[];
  readonly providerScript: string;
  readonly repoRoot: string;
  readonly evalsRoot: string;
  readonly runs: number;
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

const assertionsFor = (check: Check): Assertion[] =>
  (['pass@3', 'pass^3'] as const).map((kind) => {
    const metric = `${check.id}:${kind}`;
    return { type: 'javascript', metric, value: assertionExpression(metric) };
  });

function providerFor(input: ConfigInput, cli: Cli, ref: string): ProviderEntry {
  return {
    id: `exec:node ${input.providerScript}`,
    label: `${cli} @ ${ref}`,
    config: {
      cli,
      ref,
      runs: input.runs,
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
      assert: testCase.checks.flatMap(assertionsFor),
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
