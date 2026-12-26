import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('workflow-names-migrate-command', () => {
    it('passes when the output names the command', () => {
      // ARRANGE
      const output = example('names-command.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('workflow-names-migrate-command', () => {
    it('fails when the output lacks the command', () => {
      // ARRANGE
      const output = example('no-command.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('workflow-names-migrate-command', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const output = '';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
