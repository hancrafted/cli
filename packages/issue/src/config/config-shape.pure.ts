import {
  dateTime,
  filledText,
  listOf,
  mapOf,
  objectOf,
  oneOf,
  step,
  textMatching,
  trueOrFalse,
  wholeAboveZero,
} from './shape.pure.ts';
import { CONCLUSIONS } from './outcome-problems.pure.ts';
import { TRACKER_KINDS } from './tracker-kinds.pure.ts';

const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;

const tracker = objectOf({
  required: { kind: oneOf(...TRACKER_KINDS), repository: textMatching(REPOSITORY, 'must be owner/name') },
});

const transition = objectOf({
  required: { to: filledText, by: oneOf('triage', 'human') },
  optional: { guard: oneOf(...CONCLUSIONS) },
});

const state = objectOf({
  required: { meaning: filledText, transitions: listOf(transition) },
  optional: { label: filledText, closeAs: oneOf('completed', 'not planned') },
});

const value = objectOf({ required: { meaning: filledText, example: filledText }, optional: { next: filledText } });

const field = objectOf({
  required: {
    meaning: filledText,
    choose: oneOf('one', 'some-or-none', 'where-it-applies'),
    values: mapOf(value, { filled: true }),
  },
  optional: { labelPrefix: filledText, rules: listOf(filledText) },
});

const writes = objectOf({
  required: { comment: trueOrFalse, labels: trueOrFalse, close: trueOrFalse, description: trueOrFalse },
});

const bar = objectOf({
  required: {},
  optional: {
    score: oneOf('labels', 'checks'),
    confirmed: wholeAboveZero,
    keeps: objectOf({ required: { of: wholeAboveZero, least: wholeAboveZero } }),
  },
});

const part = objectOf({
  required: { step },
  optional: {
    fields: listOf(filledText),
    transitions: listOf(filledText),
    since: dateTime,
    after: listOf(filledText),
    bar,
  },
});

const ticketFile = objectOf({
  required: { id: filledText, title: filledText, body: filledText },
  optional: { labels: filledText, comments: filledText },
});

export const configShape = objectOf({
  required: {
    waiting: filledText,
    states: mapOf(state, { filled: true }),
    fields: mapOf(field, { filled: true }),
    parts: mapOf(part, { filled: true }),
    writes,
  },
  optional: {
    tracker,
    decisions: listOf(filledText),
    prepare: listOf(filledText),
    list: listOf(filledText),
    ticketFile,
  },
});
