/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-005-naming.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['unit-suffix-in-full'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const run = async (source: string) => {
  const { ctx, violations } = fakeRuleContext({ 'harness.config.json': CONFIG, 'src/a.ts': source });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it.each([
    'const retryDelayMilliseconds = 5;',
    'const TIMEOUT_MILLISECONDS = 5;',
    'function isAdmin(): boolean { return true; }',
    'const items = [];',
    'interface Box { widthPixels: number }',
  ])('passes %s', async (source) => {
    // ARRANGE
    const expected: unknown[] = [];
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    [`const fade${'Ms'} = 5;`, 'Milliseconds'],
    [`const FADE_${'MS'} = 5;`, 'Milliseconds'],
    [`let fade_${'ms'} = 5;`, 'Milliseconds'],
    [`const gap${'Px'} = 5;`, 'Pixels'],
    [`function room${'Min'}() {}`, 'Minutes or Minimum'],
    [`type Opts = { delay${'Sec'}: number };`, 'Seconds'],
  ])('fails %s', async (source, fullWord) => {
    // ARRANGE
    const tag = '(HCODE-005 [unit-suffix-in-full])';
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(messagesOf(violations)).toContain(fullWord);
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('ignores comment lines and strings that are not declarations', async () => {
    // ARRANGE
    const source = `// const fade${'Ms'} = 5;\nconsole.log('delay${'Ms'}');\n`;
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
