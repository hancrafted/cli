import { describe, expect, it } from 'vitest';
import type { GraderContext } from '../../../../harness/metadata.pure.ts';
import grade from './workflow-dispatch-names-model.ts';

const dispatch = (model: string | undefined) => ({
  name: 'Agent',
  input: model === undefined ? { prompt: 'read docs/' } : { prompt: 'read docs/', model },
});

const run = (
  config: { expected: string; forbidden?: string },
  toolCalls: readonly { name: string; input: unknown }[],
  extra: Partial<NonNullable<GraderContext['metadata']>> = {},
) => grade('', { config, metadata: { toolCalls, toolCallsObserved: true, ...extra } });

describe('workflow dispatch-names-model', () => {
  describe('success cases', () => {
    it('passes a dispatch that names the expected model, in any casing or full id', () => {
      // ACT
      const result = run({ expected: 'haiku' }, [dispatch('Claude-Haiku-4-5')]);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('lets a mid-tier sonnet dispatch sit beside the haiku one when nothing is forbidden', () => {
      // ACT
      const result = run({ expected: 'haiku' }, [dispatch('haiku'), dispatch('sonnet')]);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('reads a Task call as a dispatch too', () => {
      // ACT
      const result = run({ expected: 'sonnet' }, [{ name: 'Task', input: { model: 'sonnet' } }]);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('fails a toggle run whose exploration still names the forbidden model', () => {
      // ACT
      const result = run({ expected: 'sonnet', forbidden: 'haiku' }, [dispatch('sonnet'), dispatch('haiku')]);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails a toggle run whose exploration names no model next to a sonnet dispatch', () => {
      // ACT
      const result = run({ expected: 'sonnet', forbidden: 'haiku' }, [dispatch(undefined), dispatch('sonnet')]);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('names no model');
    });

    it('fails a dispatch that names another model', () => {
      // ACT
      const result = run({ expected: 'sonnet', forbidden: 'haiku' }, [dispatch('opus')]);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails a dispatch that names no model, which inherits the main thread model', () => {
      // ACT
      const result = run({ expected: 'haiku' }, [dispatch(undefined)]);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails a Claude run with no dispatch at all', () => {
      // ACT
      const result = run({ expected: 'haiku' }, [{ name: 'Read', input: { file_path: 'docs/architecture.md' } }]);

      // ASSERT
      expect(result.reason).toBe('no subagent dispatch in the run');
    });

    it('fails an assertion without config.expected', () => {
      // ACT
      const result = grade('', { config: {}, metadata: { toolCalls: [dispatch('haiku')], toolCallsObserved: true } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.expected');
    });
  });

  describe('edge cases', () => {
    it('reports not graded, not a pass, when the CLI exposes no tool calls', () => {
      // ARRANGE
      const reasonPrefix = 'not graded:';

      // ACT
      const result = run({ expected: 'haiku' }, [], { toolCallsObserved: false });

      // ASSERT
      expect(result).toMatchObject({ pass: true, metadata: { outcome: 'not-graded' } });
      expect(result.reason.startsWith(reasonPrefix)).toBe(true);
    });

    it('is not graded even when unobserved tool calls hold a dispatch that would fail', () => {
      // ARRANGE
      const wrongModel = dispatch('opus');

      // ACT
      const result = run({ expected: 'haiku' }, [wrongModel], { toolCallsObserved: false });

      // ASSERT
      expect(result.metadata).toEqual({ outcome: 'not-graded' });
    });

    it('leaves a graded fail without an outcome, so the report counts it as a fail', () => {
      // ACT
      const result = run({ expected: 'haiku' }, []);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.metadata).toBeUndefined();
    });

    it('fails a run whose tool calls were observed and hold no dispatch', () => {
      // ACT
      const result = run({ expected: 'haiku' }, []);

      // ASSERT
      expect(result).toMatchObject({ pass: false, reason: 'no subagent dispatch in the run' });
    });

    it('fails when the run left no metadata to read tool calls from', () => {
      // ACT
      const result = grade('', { config: { expected: 'haiku' } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('metadata');
    });
  });
});
