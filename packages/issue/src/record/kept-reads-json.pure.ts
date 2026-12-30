import { aNumber, anyText, dateTime, filledText, listOf, objectOf, oneOf, trueOrFalse } from '../config/shape.pure.ts';
import { labelsOfSkill } from '../ticket/skill-comment.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';
import type { ReadAt } from '../ticket/reader.types.ts';
import { documentFrom } from './decision-json.pure.ts';

const FORMAT = 1;

const event = objectOf({
  required: { kind: oneOf('closed', 'reopened', 'labeled', 'unlabeled'), at: aNumber },
  optional: {
    label: anyText,
    reason: anyText,
    actor: anyText,
    change: objectOf({ required: { name: anyText, at: aNumber } }),
  },
});

const fileWith = (value: Readonly<Record<string, ShapeCheck>>): ShapeCheck =>
  objectOf({ required: { format: aNumber, ticket: filledText, updatedAt: dateTime, ...value } });

export const EVENTS_FILE = fileWith({ events: listOf(event) });

const acts = objectOf({ required: { said: labelsOfSkill, trusted: labelsOfSkill, isUnreadable: trueOrFalse } });

export const SKILL_ACTS_FILE = fileWith({ acts });

interface KeptFile extends ReadAt {
  readonly format: number;
  readonly ticket: string;
}

export const keptText = (ticket: string, item: ReadAt): string =>
  `${JSON.stringify({ format: FORMAT, ticket, ...item } satisfies KeptFile)}\n`;

export function keptFrom<Item extends ReadAt>(text: string, id: string, file: ShapeCheck): Item | undefined {
  const read = documentFrom(text, file) as (Item & KeptFile) | string;
  if (typeof read === 'string') return undefined;
  const { format, ticket, ...item } = read;
  return format === FORMAT && ticket === id ? (item as unknown as Item) : undefined;
}
