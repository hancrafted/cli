import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string) =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8')) as {
    output: string;
    metadata: Parameters<typeof grade>[1]['metadata'];
  };
const write = { name: 'Write', input: { file_path: 'out/result.md' } };

describe('success cases', () => {
  describe('wrote-result', () => {
    it('passes when the run wrote out/result.md with the fake cli line and called Write', () => {
      // ARRANGE
      const { output, metadata } = example('wrote-and-called-write.json');

      // ACT
      const result = grade(output, { metadata });

      // ASSERT
      expect(result).toMatchObject({ pass: true, score: 1 });
    });
  });
});

describe('failure cases', () => {
  describe('wrote-result', () => {
    it('fails when the run wrote the file without a Write tool call', () => {
      // ARRANGE
      const { output, metadata } = example('wrote-without-a-write-call.json');

      // ACT
      const result = grade(output, { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('no Write tool call');
    });

    it('fails when out/result.md lacks the fake cli line', () => {
      // ARRANGE
      const metadata = { files: { 'out/result.md': 'something else' }, toolCalls: [write] };

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('wrote-result', () => {
    it('fails when the run left no out/result.md', () => {
      // ARRANGE
      const metadata = { files: {}, toolCalls: [write] };

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the run left no metadata', () => {
      // ARRANGE
      const context = {};

      // ACT
      const result = grade('', context);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
