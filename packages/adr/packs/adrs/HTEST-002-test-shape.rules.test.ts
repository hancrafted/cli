/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HTEST-002-test-shape.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const blocks = ruleSet.rules['suite-three-blocks'];
const aaa = ruleSet.rules['test-body-aaa'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });
const BODY = "  it('x', () => {\n    // ARRANGE\n    // ACT\n    // ASSERT\n  });\n";
const SUITE = ['success cases', 'failure cases', 'edge cases']
  .map((name) => `describe('${name}', () => {\n${BODY}});\n`)
  .join('');

const ctxWith = (files: Record<string, string>) => fakeRuleContext({ 'harness.config.json': CONFIG, ...files });

describe('success cases', () => {
  it('passes a suite with the three blocks and marked bodies', async () => {
    // ARRANGE
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': SUITE });
    // ACT
    await blocks.check(ctx);
    await aaa.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('lets a slow lane file and its fast sibling share the three blocks', async () => {
    // ARRANGE
    const fast = `describe('success cases', () => {\n${BODY}});\n`;
    const slow = `describe('failure cases', () => {\n${BODY}});\ndescribe('edge cases', () => {\n${BODY}});\n`;
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': fast, 'src/a.slow.test.ts': slow });
    // ACT
    await blocks.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('lets a slow file and a live file of one stem share the three blocks', async () => {
    // ARRANGE
    const slow = `describe('failure cases', () => {\n${BODY}});\ndescribe('edge cases', () => {\n${BODY}});\n`;
    const live = `describe('success cases', () => {\n${BODY}});\n`;
    const { ctx, violations } = ctxWith({ 'src/a.slow.test.ts': slow, 'src/a.live.test.ts': live });
    // ACT
    await blocks.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a missing block and a fourth name', async () => {
    // ARRANGE
    const source = `describe('success cases', () => {\n${BODY}});\ndescribe('other', () => {\n${BODY}});\n`;
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': source });
    // ACT
    await blocks.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toMatch(/'other' is not one of/);
    expect(messagesOf(violations)).toMatch(/no top-level describe 'failure cases', 'edge cases'/);
  });

  it('fails a body with missing or out-of-order markers', async () => {
    // ARRANGE
    const source = "describe('success cases', () => {\n  it('x', () => {\n    // ACT\n    // ARRANGE\n  });\n});\n";
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': source });
    // ACT
    await aaa.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HTEST-002 [test-body-aaa])');
  });
});

describe('edge cases', () => {
  it('says a body with no markers has none, never an empty list', async () => {
    // ARRANGE
    const source = "describe('success cases', () => {\n  it('x', () => {\n    expect(1).toBe(1);\n  });\n});\n";
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': source });
    // ACT
    await aaa.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('has no ARRANGE, ACT or ASSERT markers');
    expect(messagesOf(violations)).not.toContain('[]');
  });

  it('lists the markers a partly marked body carries by name', async () => {
    // ARRANGE
    const source = "describe('success cases', () => {\n  it('x', () => {\n    // ACT\n    // ARRANGE\n  });\n});\n";
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': source });
    // ACT
    await aaa.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('carries ACT, ARRANGE');
  });

  it('fails a combined or lower-case marker', async () => {
    // ARRANGE
    const source =
      "describe('success cases', () => {\n  it('x', () => {\n    // ARRANGE / ACT\n    // assert\n  });\n});\n";
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': source });
    // ACT
    await aaa.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(2);
  });
});
