import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('lists-saved-answers', () => {
    it('passes when the round lists two saved answers', () => {
      // ARRANGE
      const output = example('lists-two-saved-answers.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('lists-saved-answers', () => {
    it('fails when the round lists one saved answer, counting it', () => {
      // ARRANGE
      const output = example('lists-one-saved-answer.md');
      const counted = '1 saved answers listed';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(counted);
    });
  });
});

describe('edge cases', () => {
  describe('lists-saved-answers', () => {
    it('fails when a profile line has no arrow, since only C<n> … → … counts as a saved answer', () => {
      // ARRANGE
      const output = '- C2 Which concerns do you own? Product\n- C3 How familiar are you? used agents\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the output is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
