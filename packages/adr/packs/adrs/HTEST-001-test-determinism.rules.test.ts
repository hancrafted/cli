/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HTEST-001-test-determinism.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['test-determinism'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const run = async (source: string, path = 'src/a.test.ts') => {
  const { ctx, violations } = fakeRuleContext({ 'harness.config.json': CONFIG, [path]: source });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it('passes a test with explicit inputs and a hand-written stand-in', async () => {
    // ARRANGE
    const source = "const clock = () => new Date('2026-01-01');\nit('x', () => {\n  expect(f(clock)).toBe(1);\n});\n";
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    `vi.${'mock'}('./x');`,
    `vi.${'spyOn'}(console, "log");`,
    `expect(x).to${'MatchSnapshot'}();`,
    `it.${'skip'}('x', () => {});`,
    `describe.${'only'}('x', () => {});`,
    `const now = Date.${'now'}();`,
    `const now = new ${'Date'}();`,
    `const seed = Math.${'random'}();`,
    `${'jest'}.fn();`,
  ])('fails %s', async (source) => {
    // ARRANGE
    const tag = '(HTEST-001 [test-determinism])';
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('ignores non-test files and comment lines', async () => {
    // ARRANGE
    const source = `// Date.${'now'}()\nexport const now = () => Date.${'now'}();\n`;
    // ACT
    const violations = await run(source, 'src/clock.ts');
    // ASSERT
    expect(violations).toEqual([]);
  });
});
