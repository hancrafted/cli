import { anyText, filledText, listOf, mapOf, objectOf, oneOf, trueOrFalse } from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import { agentRunShape } from '../score/result.pure.ts';
import type { ReplayResult } from './replay-result.types.ts';

const orNull =
  (check: Check): Check =>
  (value, path) =>
    value === null ? [] : check(value, path);

const anything: Check = () => [];

const graded = objectOf({
  required: { result: oneOf('holds', 'does not hold', 'unusable'), reasons: listOf(anyText) },
  optional: { exitCode: anything, output: anyText },
});

const run = agentRunShape({
  check: objectOf({ required: { script: anyText, covers: anyText, old: graded, new: graded } }),
  gone: objectOf({ required: { script: anyText, quote: anyText, old: graded } }),
  none: anyText,
});

const hashes = objectOf({ required: { set: filledText, config: filledText, skill: filledText, message: filledText } });

const resultShape = objectOf({
  required: {
    at: filledText,
    hancrafted: filledText,
    hashes,
    agent: oneOf('copilot', 'claude'),
    standIn: trueOrFalse,
    model: orNull(filledText),
    effort: orNull(anyText),
    selected: listOf(filledText),
    notSelected: listOf(filledText),
    complete: trueOrFalse,
    results: mapOf(objectOf({ required: { agent: run }, optional: { earlier: listOf(run) } })),
  },
});

export function replayResultFrom(document: unknown): ReplayResult {
  const problems = resultShape(document, 'result');
  if (problems.length > 0) throw new Error(problems.join('; '));
  return document as ReplayResult;
}
