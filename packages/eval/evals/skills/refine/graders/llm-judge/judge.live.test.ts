import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { failsFor, type Proof } from '../../../../harness/proof.pure.ts';

// The real judge on labeled outputs (AC-10): opt in with EVALS_LIVE=1; it spends one `claude -p` call per output.
const LIVE = process.env.EVALS_LIVE === '1';
const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;
const ERRORED = 2;
const RUBRIC_PREFIX = 'file://';

const skill = path.join(import.meta.dirname, '../..');
const repoRoot = path.resolve(skill, '../../..');
const judgeProvider = path.join(repoRoot, 'evals/harness/promptfoo/judge-provider.ts');

interface Case {
  readonly description: string;
  readonly vars?: { readonly rubric?: string };
  readonly assert?: readonly { readonly type: string }[];
  readonly metadata?: { readonly proof?: Proof };
}

const read = (...parts: string[]): string => readFileSync(path.join(skill, ...parts), 'utf8');
const judged = (JSON.parse(read('cases/calibration.json')) as Case[]).filter(({ assert = [] }) =>
  assert.some(({ type }) => type === 'llm-rubric'),
);
// The judge's model comes from the skill's own promptfooconfig.yaml, so the proof runs the judge as a run does.
const judgeConfig = (
  parse(read('promptfooconfig.yaml')) as { defaultTest: { options: { provider: { config: unknown } } } }
).defaultTest.options.provider.config;

const scratch = mkdtempSync(path.join(tmpdir(), 'judge-live-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

interface Row {
  readonly success: boolean;
  readonly error?: string;
  /** promptfoo: 0 none, 1 an assertion failed, 2 the row errored (a judge that could not answer). */
  readonly failureReason?: number;
  readonly testCase: { readonly metadata?: { readonly label?: string } };
}

function judgeOutputs(testCase: Case): { rows: Row[]; labels: Map<string, boolean> } {
  const proof = testCase.metadata?.proof ?? { passes: [], fails: [] };
  // The judge is held to the bare fails names and the entries aimed at its rubric; entries aimed at a code grader are not its business.
  const labels = new Map([
    ...proof.passes.map((n) => [n, true] as const),
    ...failsFor(proof, testCase.vars?.rubric ?? '').map((n) => [n, false] as const),
  ]);
  const rubric = path.join(skill, (testCase.vars?.rubric ?? '').slice(RUBRIC_PREFIX.length));
  const config = {
    providers: ['echo'],
    prompts: ['{{labeled}}'],
    defaultTest: { options: { provider: { id: `file://${judgeProvider}`, config: judgeConfig } } },
    tests: [...labels.keys()].map((name) => ({
      vars: { labeled: `file://${path.join(skill, 'labeled-outputs', name)}`, rubric: `file://${rubric}` },
      assert: [{ type: 'llm-rubric', value: '{{rubric}}' }],
      metadata: { label: name },
    })),
  };
  const configFile = path.join(scratch, 'promptfooconfig.json');
  const outputFile = path.join(scratch, 'out.json');
  writeFileSync(configFile, JSON.stringify(config));
  // promptfoo exits 100 when a row fails, which a labeled fail output is meant to do: read the rows, not the code.
  spawnSync(
    path.join(repoRoot, 'node_modules/.bin/promptfoo'),
    ['eval', '--config', configFile, '--output', outputFile],
    {
      env: {
        ...process.env,
        PROMPTFOO_CONFIG_DIR: path.join(scratch, 'db'),
        PROMPTFOO_DISABLE_TELEMETRY: '1',
        PROMPTFOO_DISABLE_UPDATE: '1',
        PROMPTFOO_CACHE_ENABLED: 'false',
      },
      encoding: 'utf8',
    },
  );
  const saved = JSON.parse(readFileSync(outputFile, 'utf8')) as { results: { results: Row[] } };
  return { rows: saved.results.results, labels };
}

describe.runIf(LIVE)('LLM judges, live', () => {
  it('has a case to prove', () => {
    // ASSERT
    expect(judged.length).toBeGreaterThan(0);
  });

  it.each(judged.map((testCase) => [testCase.description, testCase] as const))(
    'passes each passes output and fails each fails output: %s',
    (_description, testCase) => {
      // ACT
      const { rows, labels } = judgeOutputs(testCase);

      // ASSERT
      expect(rows.filter(({ failureReason }) => failureReason === ERRORED).map(({ error }) => error)).toEqual([]);
      const verdicts = Object.fromEntries(rows.map((row) => [row.testCase.metadata?.label ?? '', row.success]));
      expect(verdicts).toEqual(Object.fromEntries(labels));
    },
    FIVE_MINUTES_MILLISECONDS,
  );
});
