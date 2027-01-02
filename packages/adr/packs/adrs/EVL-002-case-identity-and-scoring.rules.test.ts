/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext, type Reported } from '../rule-context.testing';
import ruleSet from './EVL-002-case-identity-and-scoring.rules';

const identity = ruleSet.rules['case-identity'];
const scoring = ruleSet.rules['case-scoring'];
const filesOf = (violations: Reported[]): string[] => violations.map((violation) => violation.file ?? '');
const messagesOf = (violations: Reported[]): string => violations.map(({ message }) => message).join('\n');
const IDENTITY_TAG = '(EVL-002 [case-identity])';
const SCORING_TAG = '(EVL-002 [case-scoring])';
const SKILL = 'packages/evals/evals/skills/echo/';
const SMOKE = 'evals/harness/smoke/';
const ECHO = `${SKILL}cases/echo/echo.json`;
const SPEC = `${SKILL}cases/spec/spec.json`;

const testCase = (id: string, suite: string, overrides: Record<string, unknown> = {}) => ({
  description: `${id} · names the note`,
  vars: { prompt: 'say it' },
  assert: [{ type: 'javascript', value: 'file://graders/code/saw-note/grade.ts' }],
  metadata: { id, suite, why: 'It catches an answer that skips the note.' },
  ...overrides,
});

const suiteFile = (...cases: unknown[]): string => JSON.stringify(cases, null, 2);

describe('success cases', () => {
  it('passes suites whose cases carry an ID, a suite, a one-line reason and scored assertions', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      [ECHO]: suiteFile(testCase('ECHO01', 'echo'), testCase('ECHO02', 'echo')),
      [SPEC]: suiteFile(testCase('SPC01', 'spec', { assert: [{ type: 'contains', value: 'x', weight: 2 }] })),
      [`${SKILL}cases/echo/proof/proof.json`]: '{"ECHO01":{"good":"a","bad":"b"}}',
    });
    // ACT
    await identity.check(ctx);
    await scoring.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('lets two evals reuse the same suite code, since IDs are unique within one eval', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      [ECHO]: suiteFile(testCase('ECHO01', 'echo')),
      [`${SMOKE}cases/echo/echo.json`]: suiteFile(testCase('ECHO01', 'echo')),
    });
    // ACT
    await identity.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a malformed ID, a description without its ID, a wrong suite and a missing reason', async () => {
    // ARRANGE
    const cases = [
      testCase('ECHO1', 'echo'),
      testCase('ECHO02', 'echo', { description: 'ECHO02 - names the note' }),
      testCase('ECHO03', 'spec'),
      testCase('ECHO04', 'echo', { metadata: { id: 'ECHO04', suite: 'echo', why: '  ' } }),
    ];
    const expectedCount = 4;
    const { ctx, violations } = fakeRuleContext({ [ECHO]: suiteFile(...cases) });
    // ACT
    await identity.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(expectedCount);
    expect(violations.every((violation) => violation.message.includes(IDENTITY_TAG))).toBe(true);
  });

  it('fails a suite that mixes codes, two suites that share a code and an ID used twice', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      [ECHO]: suiteFile(testCase('ECHO01', 'echo'), testCase('AB01', 'echo')),
      [SPEC]: suiteFile(testCase('ECHO01', 'spec')),
    });
    const expected = [ECHO, ECHO, SPEC, ECHO, SPEC].sort();
    // ACT
    await identity.check(ctx);
    // ASSERT
    expect(filesOf(violations).sort()).toEqual(expected);
  });

  it('fails a suite file that is not a JSON array of cases', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ [ECHO]: '{"ECHO01":{}}', [SPEC]: '[{' });
    const expected = [ECHO, SPEC].sort();
    // ACT
    await identity.check(ctx);
    // ASSERT
    expect(filesOf(violations).sort()).toEqual(expected);
  });

  it('fails a zero weight, including one nested in an assert-set', async () => {
    // ARRANGE
    const nested = { type: 'assert-set', assert: [{ type: 'contains', value: 'y', weight: 0 }] };
    const cases = [testCase('ECHO01', 'echo', { assert: [{ type: 'contains', value: 'x', weight: 0 }, nested] })];
    const expectedCount = 2;
    const { ctx, violations } = fakeRuleContext({ [ECHO]: suiteFile(...cases) });
    // ACT
    await scoring.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(expectedCount);
    expect(violations[0]?.message).toContain(SCORING_TAG);
  });

  it.each([
    ['metadata.proof', { metadata: { id: 'ECHO01', suite: 'echo', why: 'It catches a skip.', proof: 'x' } }],
    ['a labeled output', { vars: { prompt: 'labeled-outputs/a.md' } }],
    ['an example', { vars: { prompt: 'graders/code/saw-note/examples/a.md' } }],
    ['a proof round', { vars: { prompt: 'cases/echo/proof/ECHO01.good.md' } }],
  ])('fails a case file that references %s', async (_label, overrides) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ [ECHO]: suiteFile(testCase('ECHO01', 'echo', overrides)) });
    const expected = [ECHO];
    // ACT
    await scoring.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
  });
});

describe('edge cases', () => {
  it.each([
    ['a second sentence', 'It catches a skip. It also checks order.'],
    ['a line break', 'It catches\na skip.'],
    ['a reason over 200 characters', `It catches ${'a'.repeat(200)}.`],
  ])('fails a reason with %s', async (_label, why) => {
    // ARRANGE
    const cases = [testCase('ECHO01', 'echo', { metadata: { id: 'ECHO01', suite: 'echo', why } })];
    const { ctx, violations } = fakeRuleContext({ [ECHO]: suiteFile(...cases) });
    const expected = [ECHO];
    // ACT
    await identity.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
  });

  it('checks the smoke suite and a root-level eval, and skips proof data and other JSON', async () => {
    // ARRANGE
    const smoke = `${SMOKE}cases/smoke/smoke.json`;
    const { ctx, violations } = fakeRuleContext({
      [smoke]: suiteFile(testCase('SMK01', 'other')),
      'evals/skills/a/cases/a/a.json': suiteFile(testCase('AA01', 'a')),
      [`${SKILL}cases/echo/proof/proof.json`]: '{"proof":"x"}',
      [`${SKILL}fixtures/note/cases/x/x.json`]: '{}',
    });
    const expected = [smoke];
    // ACT
    await identity.check(ctx);
    await scoring.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
  });

  it('accepts a weight that is not zero and a reason of exactly 200 characters', async () => {
    // ARRANGE
    const why = `It${' a'.repeat(98)}.`.padEnd(200, 'a');
    const assert = [{ type: 'contains', value: 'x', weight: 0.5 }];
    const { ctx, violations } = fakeRuleContext({
      [ECHO]: suiteFile(testCase('ECHO01', 'echo', { assert, metadata: { id: 'ECHO01', suite: 'echo', why } })),
    });
    // ACT
    await identity.check(ctx);
    await scoring.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('checks a suite in any folder that has a promptfoo config, and no test data in acceptance/', async () => {
    // ARRANGE
    const wrong = suiteFile(testCase('ECHO1', 'echo', { assert: [{ type: 'contains', value: 'x', weight: 0 }] }));
    const { ctx, violations } = fakeRuleContext({
      'suites/shop/promptfooconfig.yaml': 'tests: []',
      'suites/shop/cases/echo/echo.json': wrong,
      'acceptance/cases/a/input/suite/promptfooconfig.yaml': 'tests: []',
      'acceptance/cases/a/input/suite/cases/echo/echo.json': wrong,
      'notes/cases/echo/echo.json': wrong,
    });
    // ACT
    await identity.check(ctx);
    await scoring.check(ctx);
    // ASSERT
    expect(new Set(filesOf(violations))).toEqual(new Set(['suites/shop/cases/echo/echo.json']));
    expect(messagesOf(violations)).toContain(IDENTITY_TAG);
    expect(messagesOf(violations)).toContain(SCORING_TAG);
  });
});
