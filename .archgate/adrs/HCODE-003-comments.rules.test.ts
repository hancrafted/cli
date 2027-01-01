/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-003-comments.rules';
import { fakeRuleContext } from '../rule-context.testing';

const rule = ruleSet.rules['no-css-comments'];

async function findings(files: Record<string, string>): Promise<string[]> {
  const { ctx, violations } = fakeRuleContext(files);
  await rule.check(ctx);
  return violations.map(({ file, line }) => `${file}:${line}`);
}

describe('success cases', () => {
  it.each([
    ['CSS with no comment', 'a { color: red; }\n'],
    ['a pointer marker', '/* decision: HCODE-003 §1 */\na { color: red; }\n'],
    ['a comment opener in double quotes', 'a { content: "/* x */"; }\n'],
    ['a comment opener in single quotes, behind an escaped quote', "a { content: 'it\\'s /* x */'; }\n"],
  ])('passes %s', async (_label, source) => {
    // ARRANGE
    const files = { 'src/a.css': source };
    // ACT
    const actual = await findings(files);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['behind code', 'a {\n  color: red; /* c */\n}\n', ['src/a.css:2']],
    ['over several lines, and the one after it', '/* one\n two */\na {}\n/* three */\n', ['src/a.css:1', 'src/a.css:4']],
    ['that never closes', 'a {}\n/* open\n', ['src/a.css:2']],
    ['after a string', 'a { content: "x"; } /* c */\n', ['src/a.css:1']],
  ])('fails a comment %s', async (_label, source, expected) => {
    // ARRANGE
    const files = { 'src/a.css': source };
    // ACT
    const actual = await findings(files);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('names its ADR, its rule and the way out', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ 'src/a.css': '/* c */\n' });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations.map(({ message }) => message)).toEqual([
      expect.stringMatching(/named token.*Ladder: HCODE-003 §2 \(HCODE-003 \[no-css-comments\]\)\.$/),
    ]);
  });
});

describe('edge cases', () => {
  it('reads each CSS file wherever it is, whatever a config says, and no generated file or test data', async () => {
    // ARRANGE
    const governed = ['app/b.css', 'root.css'];
    const skipped = ['src/t.generated.css', 'acceptance/a.css', 'skills/x/evals/a.css', 'src/fixtures/a.css', 'src/a.ts'];
    const files = {
      'harness.config.json': JSON.stringify({ sourceGlobs: ['src/**/*.ts'], adrExemptions: { 'HCODE-003': ['app/**'] } }),
      ...Object.fromEntries([...governed, ...skipped].map((path) => [path, '/* c */\n'])),
    };
    // ACT
    const actual = await findings(files);
    // ASSERT
    expect(actual).toEqual(['app/b.css:1', 'root.css:1']);
  });
});
