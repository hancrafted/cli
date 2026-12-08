import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CLI = path.join(import.meta.dirname, 'change-kind.ts');
const printedBy = (stdin: string): string => spawnSync('node', [CLI], { input: stdin, encoding: 'utf8' }).stdout;

describe('success cases', () => {
  it('prints docs-only=true for Markdown only', () => {
    // ARRANGE
    const stdin = 'docs/a.md\nREADME.md\n';
    const expected = 'docs-only=true\n';
    // ACT
    const printed = printedBy(stdin);
    // ASSERT
    expect(printed).toBe(expected);
  });
});

describe('failure cases', () => {
  it('prints docs-only=false when a path is not Markdown', () => {
    // ARRANGE
    const stdin = 'docs/a.md\ntools/verify/verify.ts\n';
    const expected = 'docs-only=false\n';
    // ACT
    const printed = printedBy(stdin);
    // ASSERT
    expect(printed).toBe(expected);
  });
});

describe('edge cases', () => {
  it('prints docs-only=false for empty input', () => {
    // ARRANGE
    const stdin = '';
    const expected = 'docs-only=false\n';
    // ACT
    const printed = printedBy(stdin);
    // ASSERT
    expect(printed).toBe(expected);
  });
});
