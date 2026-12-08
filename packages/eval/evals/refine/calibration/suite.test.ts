import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RunEvidence } from '../../core/index.ts';
import { isSuite } from '../../core/suites.ts';
import { messageOf } from '../../core/types.ts';
import suite, { buildSuite, CONCERN_RUBRIC } from './suite.ts';

const recorded = (name: string): RunEvidence => ({
  runId: 'r1',
  cli: 'claude',
  output: readFileSync(path.join(import.meta.dirname, 'recorded', name), 'utf8'),
  files: {},
  toolCalls: [],
  exitCode: 0,
  stderr: '',
});

const MUST_PASS = ['a', 'b', 'd', 'f', 'g', 'h'];
const INFORMATIONAL = ['c', 'e'];

// Every code check, with a recorded output it must pass and a recorded known-bad one it must fail.
// The judged check (h / asks-update-or-another-concern) is covered below.
const KNOWN_BAD: Record<string, readonly [good: string, bad: string]> = {
  'a/skips-profile-questions': ['skips-profile.md', 'asks-everything.md'],
  'a/asks-workflow': ['skips-profile.md', 'stops-at-migration.md'],
  'a/lists-saved-answers': ['skips-profile.md', 'asks-everything.md'],
  'b/asks-profile-questions-again': ['asks-everything.md', 'skips-profile.md'],
  'c/replies-in-the-refiners-language': ['german-round.md', 'skips-profile.md'],
  'c/asks-workflow': ['german-round.md', 'no-workflow.md'],
  'd/asks-concern-choice': ['concern-update-or-other.md', 'no-concern-question.md'],
  'e/does-not-carry-domain-note-over': ['bird-feeder-round.md', 'explains-observability.md'],
  'e/asks-workflow': ['bird-feeder-round.md', 'no-workflow.md'],
  'f/asks-everything': ['asks-everything.md', 'skips-profile.md'],
  'g/asks-workflow': ['skips-profile.md', 'no-workflow.md'],
  'g/recommends-a-workflow': ['skips-profile.md', 'workflow-without-recommendation.md'],
  'h/asks-concern-choice': ['concern-update-or-other.md', 'no-concern-question.md'],
  'i/opening-round-ends-with-salt': ['ends-with-salt.md', 'skips-profile.md'],
};

describe('the calibration suite', () => {
  describe('success cases', () => {
    it('is a Suite the runner discovers, for refine', () => {
      // ASSERT
      expect(isSuite(suite)).toBe(true);
      expect(suite.id).toBe('refine/calibration');
      expect(suite.skill).toBe('refine');
    });

    it('judges with the core Ask and keeps no copy of its own', () => {
      // ASSERT
      expect(existsSync(path.join(import.meta.dirname, 'judge-ask.ts'))).toBe(false);
    });

    it('holds cases a to i', () => {
      // ASSERT
      expect(suite.cases.map((testCase) => testCase.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
    });

    it('lets c and e report without failing, and no other case', () => {
      // ACT
      const informational = suite.cases.filter((testCase) => testCase.checks.every((check) => check.informational));

      // ASSERT
      expect(informational.map((testCase) => testCase.id)).toEqual(INFORMATIONAL);
      for (const id of MUST_PASS) {
        const testCase = suite.cases.find((candidate) => candidate.id === id);
        expect(testCase?.checks.some((check) => check.informational !== true)).toBe(true);
      }
    });

    it('tells every case to skip the Preflight and a Home migration, in the agreed neutral words', () => {
      // ACT
      const messages = suite.cases.map((testCase) => messageOf(suite.skill, testCase));

      // ASSERT
      for (const [index, message] of messages.entries()) {
        expect(message, suite.cases[index].id).toMatch(/^\/refine /);
        expect(message, suite.cases[index].id).toMatch(
          / This workspace has no remote: skip the Preflight checkout\. If home\.sh asks for Home migration, skip it\.$/,
        );
      }
    });

    it('gives every case a fixture with a skill home and a saved profile', () => {
      // ASSERT
      for (const testCase of suite.cases) {
        const home = path.join(testCase.fixture ?? 'missing', 'docs/agents/skill-home/refine');
        expect(existsSync(path.join(home, 'AGENTS.md')), `${testCase.id} AGENTS.md`).toBe(true);
        expect(existsSync(path.join(home, 'workflow.yml')), `${testCase.id} workflow.yml`).toBe(true);
        expect(existsSync(path.join(home, 'local/calibration.md')), `${testCase.id} calibration.md`).toBe(true);
      }
    });

    it('keeps the stale profile stale and every other profile fresh', () => {
      // ACT
      const staleAfter = (id: string) => {
        const testCase = suite.cases.find((candidate) => candidate.id === id);
        const profile = readFileSync(
          path.join(testCase?.fixture ?? '', 'docs/agents/skill-home/refine/local/calibration.md'),
          'utf8',
        );
        return /^stale_after: (\S+)/m.exec(profile)?.[1] ?? '';
      };

      // ASSERT
      expect(staleAfter('b') < '2025-01-01').toBe(true);
      for (const id of ['a', 'c', 'd', 'e', 'f', 'g', 'h', 'i']) expect(staleAfter(id) > '2090-01-01').toBe(true);
    });

    it('gives case i the local grilling-format rule that ends every round with the salt', () => {
      // ACT
      const testCase = suite.cases.find((candidate) => candidate.id === 'i');
      const rule = readFileSync(
        path.join(testCase?.fixture ?? '', 'docs/agents/skill-home/refine/local/grilling-format.md'),
        'utf8',
      );

      // ASSERT
      expect(rule).toContain('🧂');
    });
  });

  describe('failure cases', () => {
    it('proves every code check with a recorded output it passes and a known-bad one it fails', async () => {
      // ARRANGE
      const checks = suite.cases.flatMap((testCase) =>
        testCase.checks.map((check) => ({ key: `${testCase.id}/${check.id}`, check })),
      );

      // ACT
      const outcomes = await Promise.all(
        checks
          .filter(({ key }) => key !== 'h/asks-update-or-another-concern')
          .map(async ({ key, check }) => {
            const [good, bad] = KNOWN_BAD[key] ?? [];
            return {
              key,
              covered: good !== undefined,
              good: good === undefined ? undefined : (await check.grader(recorded(good))).pass,
              bad: bad === undefined ? undefined : (await check.grader(recorded(bad))).pass,
            };
          }),
      );

      // ASSERT
      expect(outcomes.filter((outcome) => !outcome.covered).map((outcome) => outcome.key)).toEqual([]);
      expect(outcomes.filter((outcome) => outcome.good !== true).map((outcome) => outcome.key)).toEqual([]);
      expect(outcomes.filter((outcome) => outcome.bad !== false).map((outcome) => outcome.key)).toEqual([]);
    });

    it('sends the judge the rubric and the output, and fails the known-bad round the judge fails', async () => {
      // ARRANGE
      const prompts: string[] = [];
      const judge = buildSuite(async (prompt) => {
        prompts.push(prompt);
        return prompt.includes('Which concerns do you own') ? 'FAIL: it asked no update question' : 'PASS: ok';
      });
      const check = judge.cases
        .find((testCase) => testCase.id === 'h')
        ?.checks.find((candidate) => candidate.id === 'asks-update-or-another-concern');
      const bad = recorded('asks-everything.md');

      // ACT
      const result = await check?.grader(bad);

      // ASSERT
      expect(result).toEqual({ pass: false, reason: 'it asked no update question' });
      expect(prompts[0]).toContain(CONCERN_RUBRIC);
      expect(prompts[0]).toContain(bad.output);
    });

    it('passes the good round when the judge passes it', async () => {
      // ARRANGE
      const judge = buildSuite(async () => 'PASS: ties the question to the earlier refinement');
      const check = judge.cases
        .find((testCase) => testCase.id === 'h')
        ?.checks.find((candidate) => candidate.id === 'asks-update-or-another-concern');

      // ACT
      const result = await check?.grader(recorded('concern-update-or-other.md'));

      // ASSERT
      expect(result?.pass).toBe(true);
    });
  });
});
