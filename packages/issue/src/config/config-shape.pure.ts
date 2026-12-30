import { dateTime, filledText, listOf, mapOf, objectOf, oneOf, step, textMatching, trueOrFalse } from './shape.pure.ts';
import { CONCLUSIONS } from './outcome-problems.pure.ts';

const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;

const tracker = objectOf({
  required: { kind: oneOf('github'), repository: textMatching(REPOSITORY, 'must be owner/name') },
});

const state = objectOf({
  required: { meaning: filledText, moves: mapOf(oneOf('triage', 'human')) },
  optional: { label: filledText, closes: oneOf('completed', 'not planned'), when: oneOf(...CONCLUSIONS) },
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

const part = objectOf({
  required: { step },
  optional: { fields: listOf(filledText), moves: listOf(filledText), since: dateTime, after: listOf(filledText) },
});

export const configShape = objectOf({
  required: {
    waiting: filledText,
    states: mapOf(state, { filled: true }),
    fields: mapOf(field, { filled: true }),
    parts: mapOf(part, { filled: true }),
    writes,
  },
  optional: { tracker, decisions: listOf(filledText), prepare: listOf(filledText) },
});
