import {
  aNumber,
  anyText,
  dateTime,
  filledText,
  listOf,
  mapOf,
  objectOf,
  oneOf,
  step,
  textMatching,
  trueOrFalse,
  usageShape,
} from '../config/shape.pure.ts';
import { CONCLUSIONS } from '../config/outcome-problems.pure.ts';
import { findingShape } from '../evidence/finding-shape.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';
import type { Decision, Intent } from './decision.types.ts';
import { decisionAsRead, intentAsRead } from './stored-names.pure.ts';

const textOrNull: ShapeCheck = (value, path) => (value === null ? [] : anyText(value, path));

const texts = listOf(anyText);

const choice = objectOf({ required: { value: filledText, reason: anyText, quote: anyText } });

const labelsOrUnknown: ShapeCheck = (value, path) => (value === 'unknown' ? [] : texts(value, path));

const made = {
  id: filledText,
  time: dateTime,
  ticket: textMatching(/^[1-9][0-9]*$/, 'must be a number'),
};

const target = { to: filledText, guard: oneOf(...CONCLUSIONS), at: dateTime };

const whereFrom = { since: dateTime, seenAt: dateTime, by: filledText };

export const versionShape = objectOf({
  required: { agent: filledText, model: textOrNull, effort: textOrNull, skillHash: anyText },
  optional: { fieldsHash: anyText },
});

const onlyTrue: ShapeCheck = (value, path) => (value === true ? [] : [`${path}: must be true`]);

const madeMove: ShapeCheck = (value, path) =>
  [true, 'half', 'unknown'].includes(value as string) ? [] : [`${path}: must be true, "half" or "unknown"`];

const intentShape = objectOf({
  required: { ...made, labels: texts },
  optional: {
    move: objectOf({ required: { ...target, version: versionShape }, optional: { ...whereFrom, begun: onlyTrue } }),
  },
});

const decisionShape = objectOf({
  required: {
    ...made,
    kind: oneOf('triaged', 'skipped', 'dropped', 'failed'),
    write: trueOrFalse,
    textHash: textOrNull,
    agent: filledText,
    model: textOrNull,
    effort: textOrNull,
    skillHash: anyText,
    configHash: anyText,
    steps: mapOf(step),
    reasons: texts,
    refusedConnections: texts,
    leftOutComments: aNumber,
    written: objectOf({
      required: { labels: labelsOrUnknown },
      optional: {
        comment: oneOf('created', 'updated'),
        ownComments: aNumber,
        move: objectOf({
          required: { ...target, made: madeMove },
          optional: { ...whereFrom, landedAt: dateTime, leftAt: dateTime },
        }),
      },
    }),
    milliseconds: aNumber,
  },
  optional: {
    proposal: objectOf({ required: { fields: mapOf(listOf(choice)) } }),
    finding: findingShape,
    modelAnswered: trueOrFalse,
    usage: usageShape,
    fieldsHash: anyText,
  },
});

export function documentFrom(text: string, shape: ShapeCheck, asRead = (document: unknown) => document): unknown {
  let document: unknown;
  try {
    document = asRead(JSON.parse(text));
  } catch {
    return 'is not valid JSON';
  }
  const problems = shape(document, '');
  return problems.length === 0 ? document : problems.join('; ');
}

export const decisionFrom = (text: string): Decision | string =>
  documentFrom(text, decisionShape, decisionAsRead) as Decision | string;

export const intentFrom = (text: string): Intent | string =>
  documentFrom(text, intentShape, intentAsRead) as Intent | string;
