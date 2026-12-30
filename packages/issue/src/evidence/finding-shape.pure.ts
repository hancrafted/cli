import { CONCLUSIONS } from '../config/outcome-problems.pure.ts';
import { anyText, filledText, listOf, objectOf, oneOf, trueOrFalse } from '../config/shape.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';

const texts = listOf(anyText);

const exitCode: ShapeCheck = (value, path) =>
  value === null || typeof value === 'number' ? [] : [`${path}: must be a number`];

const resultOf = (...results: readonly string[]): ShapeCheck =>
  objectOf({
    required: { result: oneOf(...results), reasons: texts },
    optional: { exitCode, output: anyText, publicReasons: texts },
  });

const offeredCheck: ShapeCheck = objectOf({
  required: {},
  optional: { script: anyText, covers: anyText, none: anyText },
});

const evidence = objectOf({
  required: { check: offeredCheck, revert: objectOf({ required: { easy: trueOrFalse, reason: anyText } }) },
  optional: {
    gone: objectOf({ required: { quote: anyText, script: anyText } }),
    wanted: objectOf({ required: { quote: anyText, source: anyText } }),
    contradiction: objectOf({ required: { path: anyText, quote: anyText, reason: anyText } }),
  },
});

export const findingShape = objectOf({
  required: {
    evidence,
    check: resultOf('solved', 'not solved', 'unusable', 'none'),
    gone: resultOf('gone', 'still there', 'unusable', 'none'),
    conclusion: oneOf(...CONCLUSIONS),
    unmet: listOf(filledText),
    state: filledText,
    commit: filledText,
  },
});
