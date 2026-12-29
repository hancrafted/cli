import { anyText, filledText, listOf, mapOf, objectOf, trueOrFalse } from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import type { ScoreResult } from './score.types.ts';

const optionalText: Check = (value, path) => (value === null ? [] : anyText(value, path));

const texts = listOf(anyText);

const amount: Check = (value, path) => (typeof value === 'number' ? [] : [`${path}: must be a number`]);

const measured = { milliseconds: amount, usage: mapOf(amount) };

const choice = objectOf({ required: { value: anyText, reason: anyText, quote: anyText } });

const agentRun = objectOf({
  required: {},
  optional: { ...measured, problems: texts, proposal: objectOf({ required: { fields: mapOf(listOf(choice)) } }) },
});

const jevRun = objectOf({ required: {}, optional: { ...measured, problems: texts, labels: mapOf(texts) } });

const resultShape = objectOf({
  required: {
    at: filledText,
    set: filledText,
    config: filledText,
    skill: filledText,
    agent: filledText,
    model: optionalText,
    effort: optionalText,
    codeAt: filledText,
    jev: trueOrFalse,
    selected: texts,
    complete: trueOrFalse,
    results: mapOf(objectOf({ required: { agent: agentRun }, optional: { jev: jevRun } })),
  },
});

export function resultFrom(document: unknown): ScoreResult {
  const problems = resultShape(document, 'result');
  if (problems.length > 0) throw new Error(problems.join('; '));
  return document as ScoreResult;
}
