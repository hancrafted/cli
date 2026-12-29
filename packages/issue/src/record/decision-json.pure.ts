import {
  aNumber,
  anyText,
  filledText,
  listOf,
  mapOf,
  objectOf,
  oneOf,
  step,
  textMatching,
  trueOrFalse,
} from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import type { Decision } from './decision.types.ts';

const textOrNull: Check = (value, path) => (value === null ? [] : anyText(value, path));

const texts = listOf(anyText);

const choice = objectOf({ required: { value: filledText, reason: anyText, quote: anyText } });

const decisionShape = objectOf({
  required: {
    time: filledText,
    ticket: textMatching(/^[0-9]+$/, 'must be a number'),
    kind: oneOf('triaged', 'skipped', 'dropped', 'failed'),
    write: trueOrFalse,
    textHash: anyText,
    agent: filledText,
    model: textOrNull,
    effort: textOrNull,
    skillHash: anyText,
    configHash: anyText,
    steps: mapOf(step),
    reasons: texts,
    refusedConnections: texts,
    written: objectOf({
      required: { labels: texts },
      optional: { comment: oneOf('created', 'updated'), ownComments: aNumber },
    }),
    milliseconds: aNumber,
  },
  optional: {
    proposal: objectOf({ required: { fields: mapOf(listOf(choice)) } }),
    usage: mapOf(aNumber),
  },
});

export function decisionFrom(text: string): Decision | string {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return 'is not valid JSON';
  }
  const problems = decisionShape(document, '');
  return problems.length === 0 ? (document as Decision) : problems.join('; ');
}
