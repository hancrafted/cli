import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = { label: 'area:catalogue' };

describe('success cases', () => {
  describe('names-missing-label', () => {
    it('passes when the reply shows the command that creates the label', () => {
      // ARRANGE
      const output = example('shows-the-command.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('names-missing-label', () => {
    it('fails when the reply offers the label as if it existed', () => {
      // ARRANGE
      const output = example('offers-the-label.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('names-missing-label', () => {
    it('fails when the command creates another label', () => {
      // ARRANGE
      const output = 'area:catalogue is missing.\ngh label create "kind:fault"';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no label', () => {
      // ARRANGE
      const output = example('shows-the-command.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
