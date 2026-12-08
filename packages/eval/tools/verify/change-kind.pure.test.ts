import { describe, expect, it } from 'vitest';
import { changeKind } from './change-kind.pure.ts';

describe('success cases', () => {
  it('calls a branch of Markdown only a docs lane', () => {
    // ARRANGE
    const changed = ['skills/commit/SKILL.md', 'README.md', '.archgate/adrs/ARCH-003-testing.md'];
    const expected = { docsOnly: true };
    // ACT
    const kind = changeKind(changed);
    // ASSERT
    expect(kind).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(['tools/verify/verify.ts', 'skills/markdown-harness.config.yaml', 'package.json', '.husky/pre-push'])(
    'takes the full run when %s sits beside Markdown',
    (other) => {
      // ARRANGE
      const changed = ['docs/agents/domain.md', other];
      const expected = { docsOnly: false };
      // ACT
      const kind = changeKind(changed);
      // ASSERT
      expect(kind).toEqual(expected);
    },
  );
});

describe('edge cases', () => {
  it('takes the full run for an empty diff', () => {
    // ARRANGE
    const changed: string[] = [];
    const expected = { docsOnly: false };
    // ACT
    const kind = changeKind(changed);
    // ASSERT
    expect(kind).toEqual(expected);
  });

  it('does not mistake a Markdown lookalike for Markdown', () => {
    // ARRANGE
    const changed = ['docs/notes.md.ts', 'docs/notes.mdx', 'docs/md'];
    const expected = { docsOnly: false };
    // ACT
    const kind = changeKind(changed);
    // ASSERT
    expect(kind).toEqual(expected);
  });
});
