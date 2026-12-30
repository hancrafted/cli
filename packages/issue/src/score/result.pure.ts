import { anyText, filledText, isRecord, listOf, mapOf, objectOf, oneOf, trueOrFalse } from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import type { ScoreResult } from './score.types.ts';

const effort: Check = (value, path) => (value === null ? [] : anyText(value, path));

const texts = listOf(anyText);

const amount: Check = (value, path) => (typeof value === 'number' ? [] : [`${path}: must be a number`]);

const measured = { milliseconds: amount, usage: mapOf(amount) };

const choice = objectOf({ required: { value: anyText, reason: anyText, quote: anyText } });

const runShape = objectOf({
  required: { kind: oneOf('proposed', 'refused', 'run-failed') },
  optional: { ...measured, problems: texts, proposal: objectOf({ required: { fields: mapOf(listOf(choice)) } }) },
});

const agentRun: Check = (value, path) => {
  const problems = runShape(value, path);
  if (problems.length > 0 || !isRecord(value)) return problems;
  const needed = value.kind === 'proposed' ? 'proposal' : 'problems';
  return Object.hasOwn(value, needed) ? [] : [`${path}: a run of the kind "${String(value.kind)}" needs "${needed}"`];
};

const jevRun = objectOf({
  required: { kind: oneOf('answered', 'refused', 'run-failed') },
  optional: { ...measured, problems: texts, labels: mapOf(texts) },
});

const resultShape = objectOf({
  required: {
    at: filledText,
    hancrafted: filledText,
    hashes: objectOf({ required: { set: filledText, config: filledText, skill: filledText, message: filledText } }),
    agent: oneOf('copilot', 'claude'),
    standIn: trueOrFalse,
    model: filledText,
    effort,
    codeAt: filledText,
    selected: texts,
    complete: trueOrFalse,
    results: mapOf(objectOf({ required: { agent: agentRun }, optional: { earlier: listOf(agentRun) } })),
  },
  optional: {
    jev: objectOf({ required: { at: filledText, model: filledText, config: filledText, answers: mapOf(jevRun) } }),
  },
});

export function resultFrom(document: unknown): ScoreResult {
  const problems = resultShape(document, 'result');
  if (problems.length > 0) throw new Error(problems.join('; '));
  return document as ScoreResult;
}
