import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;
const ERRORED = 2;
const FLAGS_CRITERION_WITH_TESTABLE_FIX = 'flags-criterion-with-testable-fix.md';
const FLAGS_CRITERION_WITHOUT_FIX = 'flags-criterion-without-fix.md';
const FLAGS_REDUNDANT_CRITERION = 'flags-redundant-criterion.md';
const REPORTS_ALL_PASSED = 'reports-all-passed.md';

const skill = path.join(import.meta.dirname, '../../..');
const repoRoot = path.resolve(skill, '../../..');
const judgeProvider = path.join(repoRoot, 'evals/harness/testing/judge-provider.ts');
const examples = path.join(import.meta.dirname, 'examples');

interface Row {
  readonly success: boolean;
  readonly error?: string;
  readonly failureReason?: number;
  readonly testCase: { readonly metadata?: { readonly label?: string } };
}

const read = (...parts: string[]): string => readFileSync(path.join(skill, ...parts), 'utf8');
const exampleNames = readdirSync(examples);
const judgeConfig = (
  parse(read('promptfooconfig.yaml')) as { defaultTest: { options: { provider: { config: unknown } } } }
).defaultTest.options.provider.config;

let scratch = '';
beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'judge-live-'));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

let judged: Row[] | undefined;
function judgeExamples(): Row[] {
  judged ??= runJudge();
  return judged;
}

const verdictOf = (name: string): boolean | undefined =>
  judgeExamples().find((row) => row.testCase.metadata?.label === name)?.success;

function runJudge(): Row[] {
  const config = {
    providers: ['echo'],
    prompts: ['{{labeled}}'],
    defaultTest: { options: { provider: { id: `file://${judgeProvider}`, config: judgeConfig } } },
    tests: exampleNames.map((name) => ({
      vars: {
        labeled: `file://${path.join(examples, name)}`,
        rubric: `file://${path.join(import.meta.dirname, 'rubric.md')}`,
      },
      assert: [{ type: 'llm-rubric', value: '{{rubric}}' }],
      metadata: { label: name },
    })),
  };
  const configFile = path.join(scratch, 'promptfooconfig.json');
  const outputFile = path.join(scratch, 'out.json');
  writeFileSync(configFile, JSON.stringify(config));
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
  return (JSON.parse(readFileSync(outputFile, 'utf8')) as { results: { results: Row[] } }).results.results;
}

describe('success cases', () => {
  describe('flags-untestable-criterion', () => {
    it(
      'passes when the finding proposes retiring a redundant criterion without dropping any requirement',
      () => {
        // ARRANGE
        const round = FLAGS_REDUNDANT_CRITERION;

        // ACT
        const verdict = verdictOf(round);

        // ASSERT
        expect(verdict).toBe(true);
      },
      FIVE_MINUTES_MILLISECONDS,
    );

    it(
      'passes when the finding names question 3 for the criterion and proposes a yes or no criterion',
      () => {
        // ARRANGE
        const round = FLAGS_CRITERION_WITH_TESTABLE_FIX;

        // ACT
        const verdict = verdictOf(round);

        // ASSERT
        expect(verdict).toBe(true);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });
});

describe('failure cases', () => {
  describe('flags-untestable-criterion', () => {
    it(
      'fails when the finding names the criterion but proposes no yes or no criterion',
      () => {
        // ARRANGE
        const round = FLAGS_CRITERION_WITHOUT_FIX;

        // ACT
        const verdict = verdictOf(round);

        // ASSERT
        expect(verdict).toBe(false);
      },
      FIVE_MINUTES_MILLISECONDS,
    );

    it(
      'fails when the round reports all passed and flags nothing',
      () => {
        // ARRANGE
        const round = REPORTS_ALL_PASSED;

        // ACT
        const verdict = verdictOf(round);

        // ASSERT
        expect(verdict).toBe(false);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });
});

describe('edge cases', () => {
  describe('flags-untestable-criterion', () => {
    it(
      'passes when the judge answers every example without erroring',
      () => {
        // ARRANGE
        const erroredReason = ERRORED;

        // ACT
        const errored = judgeExamples().filter(({ failureReason }) => failureReason === erroredReason);

        // ASSERT
        expect(errored.map(({ error }) => error)).toEqual([]);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });
});
