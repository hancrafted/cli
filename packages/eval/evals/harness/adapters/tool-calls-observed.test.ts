import { describe, expect, it } from 'vitest';
import { claudeSpec } from './claude.ts';
import { copilotSpec } from './copilot.ts';
import { fakeSpec } from './fake.ts';

describe('which CLIs expose tool calls', () => {
  describe('success cases', () => {
    it('lets a grader trust an empty tool-call list from Claude and the stream-json stand-in', () => {
      // ACT
      const observed = [claudeSpec, fakeSpec].map((spec) => spec.toolCallsObserved);

      // ASSERT
      expect(observed).toEqual([true, true]);
    });
  });

  describe('failure cases', () => {
    it('tells a grader that Copilot exposes none, so no calls means unknown', () => {
      // ASSERT
      expect(copilotSpec.toolCallsObserved).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('has Copilot parse no tool calls from its text output', () => {
      // ARRANGE
      const stdout = 'a round\n';

      // ACT
      const parsed = copilotSpec.parse(stdout);

      // ASSERT
      expect(parsed.toolCalls).toEqual([]);
    });
  });
});
