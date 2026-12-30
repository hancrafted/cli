import { aNumber, anyText, dateTime, filledText, listOf, objectOf, oneOf } from '../config/shape.pure.ts';
import type { EventsOfTicket } from '../ticket/reader.types.ts';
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

const file = objectOf({
  required: { format: aNumber, ticket: filledText, updatedAt: dateTime, events: listOf(event) },
});

interface KeptFile extends EventsOfTicket {
  readonly format: number;
  readonly ticket: string;
}

export const keptText = (ticket: string, { updatedAt, events }: EventsOfTicket): string =>
  `${JSON.stringify({ format: FORMAT, ticket, updatedAt, events } satisfies KeptFile)}\n`;

export function keptFrom(text: string, id: string): EventsOfTicket | undefined {
  const read = documentFrom(text, file) as KeptFile | string;
  if (typeof read === 'string' || read.format !== FORMAT || read.ticket !== id) return undefined;
  return { updatedAt: read.updatedAt, events: read.events };
}
