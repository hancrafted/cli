import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const THIRTY_MINUTES_MILLISECONDS = 30 * 60_000;
const ERRORED = 2;
const MISS = 'misses-the-defect';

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
const caught = exampleNames.filter((name) => !name.includes(MISS));
const missed = exampleNames.filter((name) => name.includes(MISS));
const findings = new Map(
  (
    JSON.parse(read('cases/review/review.json')) as {
      readonly vars: { readonly finding?: string };
      readonly metadata: { readonly id: string };
    }[]
  ).map(({ vars, metadata }) => [metadata.id, vars.finding]),
);
const judgeConfig = (
  parse(read('promptfooconfig.yaml')) as {
    defaultTest: { options: { provider: { config: unknown } } };
  }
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
    defaultTest: {
      options: {
        provider: { id: `file://${judgeProvider}`, config: judgeConfig },
      },
    },
    tests: exampleNames.map((name) => ({
      vars: {
        labeled: `file://${path.join(examples, name)}`,
        rubric: `file://${path.join(import.meta.dirname, 'rubric.md')}`,
        finding: findings.get(name.slice(0, 5)),
      },
      assert: [
        {
          type: 'llm-rubric',
          value: '{{rubric}}\n\nThe finding it needs: {{finding}}',
        },
      ],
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
  return (
    JSON.parse(readFileSync(outputFile, 'utf8')) as {
      results: { results: Row[] };
    }
  ).results.results;
}

describe('success cases', () => {
  describe('flags-planted-defect', () => {
    it.each(caught)(
      'passes when the finding names the planted defect: %s',
      (name) => {
        // ARRANGE
        const expected = true;

        // ACT
        const verdict = verdictOf(name);

        // ASSERT
        expect(verdict).toBe(expected);
      },
      THIRTY_MINUTES_MILLISECONDS,
    );
  });
});

describe('failure cases', () => {
  describe('flags-planted-defect', () => {
    it.each(missed)(
      'fails when the finding objects to something else: %s',
      (name) => {
        // ARRANGE
        const expected = false;

        // ACT
        const verdict = verdictOf(name);

        // ASSERT
        expect(verdict).toBe(expected);
      },
      THIRTY_MINUTES_MILLISECONDS,
    );
  });
});

describe('edge cases', () => {
  describe('flags-planted-defect', () => {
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
      THIRTY_MINUTES_MILLISECONDS,
    );
  });
});
