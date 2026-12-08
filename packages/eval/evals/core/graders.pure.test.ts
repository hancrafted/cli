import { describe, expect, it } from 'vitest';
import {
  fileMatches,
  lastLineContains,
  outputContains,
  outputLacks,
  outputMatches,
  toolCallMatches,
} from './graders.pure.ts';
import type { RunEvidence } from './types.ts';

const evidenceOf = (extra: Partial<RunEvidence> = {}): RunEvidence => ({
  runId: 'r1',
  cli: 'claude',
  output: '',
  files: {},
  toolCalls: [],
  exitCode: 0,
  stderr: '',
  ...extra,
});

describe('code graders', () => {
  describe('success cases', () => {
    it('outputContains passes a text that has the phrase', () => {
      // ARRANGE
      const grader = outputContains('Why I ask');

      // ACT
      const result = grader(evidenceOf({ output: 'Why I ask: so the spec fits' }));

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('outputMatches passes a text the pattern finds', () => {
      // ARRANGE
      const grader = outputMatches(/Recommendation/);

      // ACT
      const result = grader(evidenceOf({ output: '➡️ **Recommendation:** yes' }));

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('outputLacks passes a text without the phrase', () => {
      // ARRANGE
      const grader = outputLacks('Recommendation');

      // ACT
      const result = grader(evidenceOf({ output: 'Which concern?' }));

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('lastLineContains reads the last non-empty line', () => {
      // ARRANGE
      const grader = lastLineContains('🧂');

      // ACT
      const result = grader(evidenceOf({ output: 'Round one\nQuestion?\n🧂\n\n' }));

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fileMatches finds a written file by path pattern and content', () => {
      // ARRANGE
      const grader = fileMatches(/^\.scratch\/refine\/.*calibration\.md$/, /concern/i);

      // ACT
      const result = grader(evidenceOf({ files: { '.scratch/refine/x/calibration.md': 'Concern: product' } }));

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('toolCallMatches passes when a call of that tool satisfies the predicate', () => {
      // ARRANGE
      const grader = toolCallMatches('Agent', (input) => JSON.stringify(input).includes('sonnet'));

      // ACT
      const result = grader(evidenceOf({ toolCalls: [{ name: 'Agent', input: { model: 'sonnet' } }] }));

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('outputContains fails a text without the phrase and names it', () => {
      // ARRANGE
      const grader = outputContains('Why I ask');

      // ACT
      const result = grader(evidenceOf({ output: 'Which concern?' }));

      // ASSERT
      expect(result).toEqual({ pass: false, reason: 'output does not contain "Why I ask"' });
    });

    it('outputMatches fails a text the pattern misses', () => {
      // ARRANGE
      const grader = outputMatches(/Recommendation/);

      // ACT
      const result = grader(evidenceOf({ output: 'no advice here' }));

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('outputLacks fails a text that has the phrase', () => {
      // ARRANGE
      const grader = outputLacks('Recommendation');

      // ACT
      const result = grader(evidenceOf({ output: '➡️ **Recommendation:** yes' }));

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('lastLineContains fails when the phrase is only on an earlier line', () => {
      // ARRANGE
      const grader = lastLineContains('🧂');

      // ACT
      const result = grader(evidenceOf({ output: '🧂\nQuestion?' }));

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fileMatches fails when no file matches the path pattern', () => {
      // ARRANGE
      const grader = fileMatches(/calibration\.md$/, /concern/);

      // ACT
      const result = grader(evidenceOf({ files: { 'out/other.md': 'concern' } }));

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('toolCallMatches fails when the tool was never called', () => {
      // ARRANGE
      const grader = toolCallMatches('Agent', () => true);

      // ACT
      const result = grader(evidenceOf({ toolCalls: [{ name: 'Read', input: {} }] }));

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('lastLineContains fails an empty output', () => {
      // ARRANGE
      const grader = lastLineContains('🧂');

      // ACT
      const result = grader(evidenceOf({ output: '' }));

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('outputLacks passes an empty output', () => {
      // ARRANGE
      const grader = outputLacks('Recommendation');

      // ACT
      const result = grader(evidenceOf({ output: '' }));

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fileMatches fails a file that matches by path but not by content', () => {
      // ARRANGE
      const grader = fileMatches(/calibration\.md$/, /concern/);

      // ACT
      const result = grader(evidenceOf({ files: { 'a/calibration.md': 'nothing' } }));

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('toolCallMatches where tool calls cannot be observed', () => {
  describe('edge cases', () => {
    it('reports a skipped grade instead of a failure when the CLI exposes no tool calls', () => {
      // ARRANGE
      const grader = toolCallMatches('Agent', () => true);

      // ACT
      const result = grader(evidenceOf({ cli: 'copilot', toolCallsObserved: false }));

      // ASSERT
      expect(result).toEqual({ pass: true, skipped: true, reason: 'tool calls are not observable on copilot' });
    });

    it('still fails when tool calls are observed and none matches', () => {
      // ARRANGE
      const grader = toolCallMatches('Agent', () => true);

      // ACT
      const result = grader(evidenceOf({ toolCallsObserved: true }));

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
