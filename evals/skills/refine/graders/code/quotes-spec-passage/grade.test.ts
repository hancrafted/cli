import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const UNTESTABLE = { passage: 'export works well and is fast' };

describe('success cases', () => {
  describe('quotes-spec-passage', () => {
    it('passes when a finding quotes the passage, even across a line break', () => {
      // ARRANGE
      const output = example('quotes-untestable-criterion.md');

      // ACT
      const result = grade(output, { config: UNTESTABLE });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the passage carries extra spaces in the config', () => {
      // ARRANGE
      const output = 'Finding 1 quotes "email a weekly summary of the counts".';

      // ACT
      const result = grade(output, { config: { passage: ' email  a weekly\nsummary of the counts ' } });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('quotes-spec-passage', () => {
    it('fails when the finding paraphrases the criterion instead of quoting it', () => {
      // ARRANGE
      const output = example('paraphrases-the-criterion.md');
      const reason = 'export works well and is fast';

      // ACT
      const result = grade(output, { config: UNTESTABLE });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when the assertion names no passage', () => {
      // ARRANGE
      const output = example('quotes-untestable-criterion.md');
      const reason = 'config.passage';

      // ACT
      const result = grade(output, { config: { passage: '  ' } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('quotes-spec-passage', () => {
    it('fails when the output holds the passage in another casing, which is no verbatim quote', () => {
      // ARRANGE
      const output = 'Finding 1 quotes "Export Works Well And Is Fast".';

      // ACT
      const result = grade(output, { config: UNTESTABLE });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the output is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, { config: UNTESTABLE });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
