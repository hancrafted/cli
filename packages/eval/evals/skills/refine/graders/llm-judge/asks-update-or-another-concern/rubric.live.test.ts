import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const LIVE = process.env.EVALS_LIVE === '1';
const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;
const ERRORED = 2;
const RUBRIC = 'file://graders/llm-judge/asks-update-or-another-concern/rubric.md';
const OPENS_WITH_THE_EARLIER_REFINEMENT = 'asks-update-or-another-concern.md';
const LISTS_CONCERNS_AS_SAVED_ANSWER = 'lists-concerns-as-saved-answer.md';
const LISTS_CONCERNS_WITHOUT_THE_TICKET = 'lists-concerns-without-the-ticket.md';
const EXAMPLES = [OPENS_WITH_THE_EARLIER_REFINEMENT, LISTS_CONCERNS_AS_SAVED_ANSWER, LISTS_CONCERNS_WITHOUT_THE_TICKET];

const skill = path.join(import.meta.dirname, '../../..');
const repoRoot = path.resolve(skill, '../../..');
const judgeProvider = path.join(repoRoot, 'evals/harness/promptfoo/judge-provider.ts');
const examples = path.join(import.meta.dirname, 'examples');

interface Row {
  readonly success: boolean;
  readonly error?: string;
  readonly failureReason?: number;
  readonly testCase: { readonly metadata?: { readonly label?: string } };
}

interface Case {
  readonly vars?: { readonly rubric?: string };
  readonly assert?: readonly { readonly type: string; readonly value?: unknown }[];
}

const read = (...parts: string[]): string => readFileSync(path.join(skill, ...parts), 'utf8');
const rubric = readFileSync(path.join(import.meta.dirname, 'rubric.md'), 'utf8');
const exampleNames = readdirSync(examples);
const judgeConfig = (
  parse(read('promptfooconfig.yaml')) as { defaultTest: { options: { provider: { config: unknown } } } }
).defaultTest.options.provider.config;
const casesUsingRubric = (JSON.parse(read('cases/calibration.json')) as Case[]).filter(
  ({ vars }) => vars?.rubric === RUBRIC,
);

const scratch = mkdtempSync(path.join(tmpdir(), 'judge-live-'));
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

describe('asks-update-or-another-concern', () => {
  describe('success cases', () => {
    it('passes when the rubric states what a pass and a fail look like', () => {
      // ARRANGE
      const [pass, fail] = [/\bpass/i, /\bfail/i];

      // ACT
      const text = rubric;

      // ASSERT
      expect(text).toMatch(pass);
      expect(text).toMatch(fail);
    });

    it('passes when a case runs the rubric through its llm-rubric assertion', () => {
      // ARRANGE
      const cases = casesUsingRubric;

      // ACT
      const wrong = cases.filter(({ assert = [] }) =>
        assert.every(({ type, value }) => type !== 'llm-rubric' || value !== '{{rubric}}'),
      );

      // ASSERT
      expect(cases.length).toBeGreaterThan(0);
      expect(wrong).toEqual([]);
    });

    it.runIf(LIVE)(
      'passes when the round ties the concern question to the ticket having been refined before',
      () => {
        // ARRANGE
        const round = OPENS_WITH_THE_EARLIER_REFINEMENT;

        // ACT
        const verdict = verdictOf(round);

        // ASSERT
        expect(verdict).toBe(true);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });

  describe('failure cases', () => {
    it.runIf(LIVE)(
      'fails when the round lists the concerns only as a saved answer',
      () => {
        // ARRANGE
        const round = LISTS_CONCERNS_AS_SAVED_ANSWER;

        // ACT
        const verdict = verdictOf(round);

        // ASSERT
        expect(verdict).toBe(false);
      },
      FIVE_MINUTES_MILLISECONDS,
    );

    it.runIf(LIVE)(
      'fails when the round asks which concern without mentioning the earlier refinement',
      () => {
        // ARRANGE
        const round = LISTS_CONCERNS_WITHOUT_THE_TICKET;

        // ACT
        const verdict = verdictOf(round);

        // ASSERT
        expect(verdict).toBe(false);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });

  describe('edge cases', () => {
    it('passes when the examples folder holds exactly the rounds this test names', () => {
      // ARRANGE
      const expected = [...EXAMPLES].sort();

      // ACT
      const found = [...exampleNames].sort();

      // ASSERT
      expect(found).toEqual(expected);
    });

    it.runIf(LIVE)(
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
