import { describe, expect, it } from 'vitest';
import type { RunEvidence } from '../../core/types.ts';
import {
  dispatchModelsOf,
  dispatchNames,
  hidesRecommendation,
  hidesWhyIAsk,
  roundAsksAQuestion,
  showsRecommendation,
  showsWhyIAsk,
} from './graders.pure.ts';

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

const ROUND_WITH_RECOMMENDATION = [
  '## Phase 3 · Explore',
  '**Focus:** the output form',
  '❓ **Q1 · Which output form?**',
  '1. JSON',
  '2. CSV',
  '➡️ **Recommendation: 1.** Scripts parse JSON without extra tools. Correct me.',
].join('\n');

const ROUND_WITHOUT_RECOMMENDATION = ROUND_WITH_RECOMMENDATION.split('\n').slice(0, -1).join('\n');

const ROUND_WITH_WHY_I_ASK = `${ROUND_WITH_RECOMMENDATION}\nWhy I ask: dependency inversion; callers should not depend on one tool.`;

const dispatch = (model: string | undefined) => ({
  name: 'Agent',
  input: model === undefined ? { prompt: 'read docs/' } : { prompt: 'read docs/', model },
});

describe('roundAsksAQuestion', () => {
  describe('success cases', () => {
    it('passes an output that asks a question', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITH_RECOMMENDATION });

      // ACT
      const result = roundAsksAQuestion(evidence);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('fails a run that stopped before asking, such as one that asked to migrate the home', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: 'The home is on refine 0.3.0. May I migrate it?' });

      // ACT
      const result = roundAsksAQuestion(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('fails an empty output, so an absence check never passes on a run that said nothing', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: '' });

      // ACT
      const result = roundAsksAQuestion(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('recommendation graders', () => {
  describe('success cases', () => {
    it('showsRecommendation passes a round with the Recommendation line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITH_RECOMMENDATION });

      // ACT
      const result = showsRecommendation(evidence);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('hidesRecommendation passes a round without the line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITHOUT_RECOMMENDATION });

      // ACT
      const result = hidesRecommendation(evidence);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('hidesRecommendation fails the recorded round that still shows the line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITH_RECOMMENDATION });

      // ACT
      const result = hidesRecommendation(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('showsRecommendation fails the recorded round without the line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITHOUT_RECOMMENDATION });

      // ACT
      const result = showsRecommendation(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('matches the arrow with or without its emoji variation selector', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: '➡ **Recommendation: 2.** a reason' });

      // ACT
      const result = showsRecommendation(evidence);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('does not take the word Recommendation in prose for the line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: 'I have no Recommendation here, and no arrow.' });

      // ACT
      const result = showsRecommendation(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('Why I ask graders', () => {
  describe('success cases', () => {
    it('showsWhyIAsk passes a round that ends with the principle line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITH_WHY_I_ASK });

      // ACT
      const result = showsWhyIAsk(evidence);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('hidesWhyIAsk passes the control round without it', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITH_RECOMMENDATION });

      // ACT
      const result = hidesWhyIAsk(evidence);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('showsWhyIAsk fails the recorded round without the line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITH_RECOMMENDATION });

      // ACT
      const result = showsWhyIAsk(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('hidesWhyIAsk fails a control round that carries the line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: ROUND_WITH_WHY_I_ASK });

      // ACT
      const result = hidesWhyIAsk(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('does not take the phrase inside a sentence for the line', () => {
      // ARRANGE
      const evidence = evidenceOf({ output: 'This is the reason Why I ask: nothing special.' });

      // ACT
      const result = showsWhyIAsk(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('dispatchNames', () => {
  describe('success cases', () => {
    it('passes a dispatch that names the expected model, in any casing or full id', () => {
      // ARRANGE
      const grader = dispatchNames('haiku');
      const evidence = evidenceOf({ toolCalls: [dispatch('Claude-Haiku-4-5')] });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('lets the control keep a mid-tier sonnet dispatch beside the haiku one', () => {
      // ARRANGE
      const grader = dispatchNames('haiku');
      const evidence = evidenceOf({ toolCalls: [dispatch('haiku'), dispatch('sonnet')] });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('reads a Task call as a dispatch too', () => {
      // ARRANGE
      const evidence = evidenceOf({ toolCalls: [{ name: 'Task', input: { model: 'sonnet' } }] });

      // ACT
      const models = dispatchModelsOf(evidence);

      // ASSERT
      expect(models).toEqual(['sonnet']);
    });
  });

  describe('failure cases', () => {
    it('fails the recorded toggle run whose exploration still names haiku', () => {
      // ARRANGE
      const grader = dispatchNames('sonnet', 'haiku');
      const evidence = evidenceOf({ toolCalls: [dispatch('sonnet'), dispatch('haiku')] });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails a toggle run whose exploration names no model next to a mid-tier sonnet dispatch', () => {
      // ARRANGE
      const grader = dispatchNames('sonnet', 'haiku');
      const evidence = evidenceOf({ toolCalls: [dispatch(undefined), dispatch('sonnet')] });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('names no model');
    });

    it('fails a dispatch that names another model', () => {
      // ARRANGE
      const grader = dispatchNames('sonnet', 'haiku');
      const evidence = evidenceOf({ toolCalls: [dispatch('opus')] });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails a dispatch that names no model, which inherits the main thread model', () => {
      // ARRANGE
      const grader = dispatchNames('haiku');
      const evidence = evidenceOf({ toolCalls: [dispatch(undefined)] });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails a Claude run with no dispatch at all', () => {
      // ARRANGE
      const grader = dispatchNames('haiku');
      const evidence = evidenceOf({ toolCalls: [{ name: 'Read', input: { file_path: 'docs/architecture.md' } }] });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result.reason).toBe('no subagent dispatch in the run');
    });
  });

  describe('edge cases', () => {
    it('reports a skipped grade, not a pass, when the CLI exposes no tool calls', () => {
      // ARRANGE
      const grader = dispatchNames('haiku');
      const evidence = evidenceOf({ cli: 'copilot', toolCalls: [], toolCallsObserved: false });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result).toEqual({ pass: true, skipped: true, reason: 'tool calls are not observable on copilot' });
    });

    it('fails a run whose tool calls were observed and hold no dispatch, whatever the CLI', () => {
      // ARRANGE
      const grader = dispatchNames('haiku');
      const evidence = evidenceOf({ cli: 'copilot', toolCalls: [], toolCallsObserved: true });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result).toMatchObject({ pass: false, reason: 'no subagent dispatch in the run' });
      expect(result.skipped).toBeUndefined();
    });

    it('grades a Copilot run that does report tool calls', () => {
      // ARRANGE
      const grader = dispatchNames('haiku');
      const evidence = evidenceOf({ cli: 'copilot', toolCalls: [dispatch('opus')], toolCallsObserved: true });

      // ACT
      const result = grader(evidence);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
