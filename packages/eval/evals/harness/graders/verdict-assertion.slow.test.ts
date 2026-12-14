import { ESLint } from 'eslint';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const eslint = new ESLint({ cwd: repoRoot });
const VERDICT_MESSAGE = 'never by a type assertion';
const UNIT_MESSAGE = 'abbreviates a unit';
const ASSERTED = "import type { Verdict } from './verdict.pure.ts';\nexport const made = { pass: true } as Verdict;\n";
const BUILT = "import { verdict } from './verdict.pure.ts';\nexport const made = verdict(true, 'built');\n";

async function restrictedMessages(source: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(source, { filePath: path.join(repoRoot, filePath) });
  return result.messages.filter((m) => m.ruleId === 'no-restricted-syntax').map((m) => m.message);
}

describe('success cases', () => {
  it('passes a Verdict built by verdict() under evals/', async () => {
    // ARRANGE
    const expected: string[] = [];

    // ACT
    const messages = await restrictedMessages(BUILT, 'evals/harness/graders/probe.ts');

    // ASSERT
    expect(messages).toEqual(expected);
  });

  it('lets verdict.pure.ts itself assert the brand', async () => {
    // ARRANGE
    const expected: string[] = [];

    // ACT
    const messages = await restrictedMessages(ASSERTED, 'evals/harness/graders/verdict.pure.ts');

    // ASSERT
    expect(messages).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(['evals/harness/graders/probe.ts', 'evals/skills/refine/graders/code/probe/grade.ts'])(
    'refuses an as Verdict assertion in %s',
    async (file) => {
      // ARRANGE
      const expected = [expect.stringContaining(VERDICT_MESSAGE)];

      // ACT
      const messages = await restrictedMessages(ASSERTED, file);

      // ASSERT
      expect(messages).toEqual(expected);
    },
  );
});

describe('edge cases', () => {
  it('keeps the unit-suffix ban beside the Verdict ban under evals/', async () => {
    // ARRANGE
    const source = `${ASSERTED}export const waitMs = 1;\n`;
    const expected = [expect.stringContaining(VERDICT_MESSAGE), expect.stringContaining(UNIT_MESSAGE)];

    // ACT
    const messages = await restrictedMessages(source, 'evals/harness/graders/probe.ts');

    // ASSERT
    expect(messages).toEqual(expected);
  });
});
