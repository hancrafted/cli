import { filledText, mapOf, objectOf, oneOf, textMatching, trueOrFalse } from './shape.pure.ts';

const REPOSITORY = /^[A-Za-z0-9_][\w.-]*\/[\w.-]+$/;

const tracker = objectOf({
  required: { kind: oneOf('github'), repository: textMatching(REPOSITORY, 'must be owner/name') },
});

const state = objectOf({
  required: { meaning: filledText, moves: mapOf(oneOf('triage', 'human')) },
  optional: { label: filledText, closes: oneOf('completed', 'not planned') },
});

const value = objectOf({ required: { meaning: filledText, example: filledText } });

const field = objectOf({
  required: {
    meaning: filledText,
    choose: oneOf('one', 'some-or-none', 'where-it-applies'),
    values: mapOf(value, { filled: true }),
  },
  optional: { labelPrefix: filledText },
});

const writes = objectOf({
  required: { comment: trueOrFalse, labels: trueOrFalse, close: trueOrFalse, description: trueOrFalse },
});

export const configShape = objectOf({
  required: {
    waiting: filledText,
    states: mapOf(state, { filled: true }),
    fields: mapOf(field, { filled: true }),
    writes,
  },
  optional: { tracker },
});
