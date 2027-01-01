import { describe, expect, it } from 'vitest';

import { unreadableGovernedFile } from './unreadable-file.pure.ts';

const USAGE_LEAD = 'usage: hancrafted markdown';

const PREFIX = 'hancrafted markdown: ';

describe('success cases', () => {
  describe('unreadableGovernedFile', () => {
    it('names the path that would not open', () => {
      // ARRANGE
      const path = 'docs/reference/api-limits.md';
      // ACT
      const refusal = unreadableGovernedFile(path);
      // ASSERT
      expect(refusal).toContain(path);
    });

    it('leads with the command, the way the runtime floor does', () => {
      // ARRANGE
      const path = 'docs/note.md';
      // ACT
      const refusal = unreadableGovernedFile(path);
      // ASSERT
      expect(refusal.startsWith(PREFIX)).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('unreadableGovernedFile', () => {
    it('is not the usage text, which is the whole point of it existing', () => {
      // ARRANGE
      const path = 'docs/note.md';
      // ACT
      const refusal = unreadableGovernedFile(path);
      // ASSERT
      expect(refusal).not.toContain(USAGE_LEAD);
    });
  });
});

describe('edge cases', () => {
  describe('unreadableGovernedFile', () => {
    it('says why refusing beats reporting, not only that it refused', () => {
      // ARRANGE
      const path = 'docs/note.md';
      const reason = 'would read as a clean one';
      // ACT
      const refusal = unreadableGovernedFile(path);
      // ASSERT
      expect(refusal).toContain(reason);
    });

    it('ends with a newline, so a terminal prompt starts on its own line', () => {
      // ARRANGE
      const path = 'docs/note.md';
      const ending = '\n';
      // ACT
      const refusal = unreadableGovernedFile(path);
      // ASSERT
      expect(refusal.endsWith(ending)).toBe(true);
    });
  });
});
