import { anyText, filledText, isRecord, listOf, objectOf, valueAt } from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import { isTriageComment } from './triage-comment.pure.ts';
import type { TrackerTicket } from './ticket-json.types.ts';
import type { Ticket } from './ticket.types.ts';

export const TICKET_FIELDS = 'number,title,body,labels,state,author,updatedAt,comments';

const author: Check = (value, path) =>
  value === null ? [] : objectOf({ required: { login: anyText }, othersAllowed: true })(value, path);

const comment = objectOf({
  required: { createdAt: filledText, body: anyText },
  optional: { author },
  othersAllowed: true,
});

type TrackerComment = TrackerTicket['comments'][number];

const isOurs = ({ body, viewerDidAuthor }: TrackerComment): boolean =>
  viewerDidAuthor === true && isTriageComment(body);

const ticketShape = objectOf({
  required: {
    title: filledText,
    body: anyText,
    labels: listOf(objectOf({ required: { name: filledText }, othersAllowed: true })),
    state: filledText,
    updatedAt: filledText,
    comments: listOf(comment),
  },
  optional: { author },
  othersAllowed: true,
});

export const numberOf = (document: unknown): unknown => valueAt(document, 'number');

export function ticketFrom(document: unknown, id: string): Ticket {
  const problems = isRecord(document) ? ticketShape(document, '') : ['it is no object'];
  if (problems.length > 0) throw new Error(`cannot read ticket ${id}: ${problems.join('; ')}`);
  const read = document as TrackerTicket;
  return {
    id,
    title: read.title,
    body: read.body,
    labels: read.labels.map((label) => label.name),
    open: read.state.toUpperCase() === 'OPEN',
    author: read.author?.login ?? '',
    updatedAt: read.updatedAt,
    comments: read.comments
      .filter((each) => !isOurs(each))
      .map((each) => ({
        author: each.author?.login ?? '',
        writtenAt: each.createdAt,
        text: each.body,
      })),
  };
}
