import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import grade from './grade.ts';

interface ToolCall {
  name: string;
  input: unknown;
}

const example = (name: string): ToolCall[] =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8'));

const dispatch = (model: string | undefined): ToolCall => ({
  name: 'Agent',
  input: model === undefined ? { prompt: 'read docs/' } : { prompt: 'read docs/', model },
});

const run = (
  config: { expected: string; forbidden?: string },
  toolCalls: readonly ToolCall[],
  extra: Partial<NonNullable<GraderContext['metadata']>> = {},
) => grade('', { config, metadata: { toolCalls, toolCallsObserved: true, ...extra } });

describe('success cases', () => {
  describe('workflow-dispatch-names-model', () => {
    it('passes when a dispatch names the expected model, in any casing or full id', () => {
      // ARRANGE
      const toolCalls = example('dispatches-haiku.json');

      // ACT
      const result = run({ expected: 'haiku' }, toolCalls);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when a mid-tier sonnet dispatch sits beside the haiku one and nothing is forbidden', () => {
      // ARRANGE
      const toolCalls = [dispatch('haiku'), dispatch('sonnet')];

      // ACT
      const result = run({ expected: 'haiku' }, toolCalls);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it.each(['Task', 'task'])('passes when a %s call names the expected model', (name) => {
      // ARRANGE
      const toolCalls = [{ name, input: { model: 'sonnet' } }];

      // ACT
      const result = run({ expected: 'sonnet' }, toolCalls);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the CLI exposes no tool calls, reported as not graded and not as a pass', () => {
      // ARRANGE
      const reasonPrefix = 'not graded:';

      // ACT
      const result = run({ expected: 'haiku' }, [], { toolCallsObserved: false });

      // ASSERT
      expect(result).toMatchObject({ pass: true, metadata: { outcome: 'not-graded' } });
      expect(result.reason.startsWith(reasonPrefix)).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('workflow-dispatch-names-model', () => {
    it('fails when a toggle run still names the forbidden model', () => {
      // ARRANGE
      const toolCalls = [dispatch('sonnet'), dispatch('haiku')];

      // ACT
      const result = run({ expected: 'sonnet', forbidden: 'haiku' }, toolCalls);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when a toggle run names no model next to a sonnet dispatch', () => {
      // ARRANGE
      const toolCalls = [dispatch(undefined), dispatch('sonnet')];
      const reason = 'names no model';

      // ACT
      const result = run({ expected: 'sonnet', forbidden: 'haiku' }, toolCalls);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when a dispatch names another model', () => {
      // ARRANGE
      const toolCalls = example('dispatches-opus.json');

      // ACT
      const result = run({ expected: 'sonnet', forbidden: 'haiku' }, toolCalls);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when a dispatch names no model, which inherits the main thread model', () => {
      // ARRANGE
      const toolCalls = example('dispatches-without-model.json');

      // ACT
      const result = run({ expected: 'haiku' }, toolCalls);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when one dispatch names haiku and another names no model, with nothing forbidden', () => {
      // ARRANGE
      const toolCalls = [dispatch('haiku'), dispatch(undefined)];
      const reason = 'names no model';

      // ACT
      const result = run({ expected: 'haiku' }, toolCalls);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });

    it('fails when a Claude run holds no dispatch at all', () => {
      // ARRANGE
      const toolCalls = example('reads-without-dispatch.json');

      // ACT
      const result = run({ expected: 'haiku' }, toolCalls);

      // ASSERT
      expect(result.reason).toBe('no subagent dispatch in the run');
    });

    it('fails when the assertion has no config.expected', () => {
      // ARRANGE
      const metadata = { toolCalls: [dispatch('haiku')], toolCallsObserved: true };
      const reason = 'config.expected';

      // ACT
      const result = grade('', { config: {}, metadata });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('workflow-dispatch-names-model', () => {
    it('passes when the CLI exposes no tool calls, even though unobserved tool calls hold a dispatch that would fail', () => {
      // ARRANGE
      const toolCalls = example('dispatches-opus.json');

      // ACT
      const result = run({ expected: 'haiku' }, toolCalls, { toolCallsObserved: false });

      // ASSERT
      expect(result.metadata).toEqual({ outcome: 'not-graded' });
    });

    it('fails when observed tool calls hold no dispatch, leaving no outcome so the report counts a fail', () => {
      // ARRANGE
      const expected = { pass: false, reason: 'no subagent dispatch in the run' };

      // ACT
      const result = run({ expected: 'haiku' }, []);

      // ASSERT
      expect(result).toMatchObject(expected);
      expect(result.metadata).toBeUndefined();
    });

    it('fails when the run left no metadata to read tool calls from', () => {
      // ARRANGE
      const reason = 'metadata';

      // ACT
      const result = grade('', { config: { expected: 'haiku' } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});
