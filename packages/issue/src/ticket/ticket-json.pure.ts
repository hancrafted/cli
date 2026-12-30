import {
  anyText,
  filledText,
  isRecord,
  listOf,
  objectOf,
  ticketNumber,
  trueOrFalse,
  valueAt,
} from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import { isTriageComment } from './triage-comment.pure.ts';
import type { TrackerTicket } from './ticket-json.types.ts';
import type { OwnComments, Ticket } from './ticket.types.ts';

export const TICKET_FIELDS = 'number,title,body,labels,state,author,updatedAt,comments,url';

const PULL_REQUEST_URL = /\/pull\/[0-9]+$/;

export class PullRequestError extends Error {
  constructor(id: string) {
    super(`ticket ${id} is a pull request`);
  }
}

const COMMENT_ID = /#issuecomment-(\d+)$/;

const author: Check = (value, path) =>
  value === null ? [] : objectOf({ required: { login: anyText }, othersAllowed: true })(value, path);

const comment = objectOf({
  required: { createdAt: filledText, body: anyText },
  optional: { author, url: filledText, viewerDidAuthor: trueOrFalse },
  othersAllowed: true,
});

type TrackerComment = TrackerTicket['comments'][number];

const isOurs = ({ body, viewerDidAuthor }: TrackerComment): boolean =>
  viewerDidAuthor === true && isTriageComment(body);

function ownCommentsOf(comments: readonly TrackerComment[]): OwnComments {
  const own = comments
    .filter((each) => isOurs(each))
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  const newest = own.at(-1);
  if (newest === undefined) return { count: 0 };
  const id = COMMENT_ID.exec(newest.url ?? '')?.[1];
  if (id === undefined) throw new Error(`cannot read the id of the comment ${newest.url}`);
  return { newest: id, count: own.length };
}

const ticketShape = objectOf({
  required: {
    number: ticketNumber,
    title: filledText,
    body: anyText,
    labels: listOf(objectOf({ required: { name: filledText }, othersAllowed: true })),
    state: filledText,
    updatedAt: filledText,
    comments: listOf(comment),
  },
  optional: { author, url: anyText },
  othersAllowed: true,
});

export const numberOf = (document: unknown): unknown => valueAt(document, 'number');

function answerAbout(document: unknown, id: string): TrackerTicket {
  const problems = isRecord(document) ? ticketShape(document, '') : ['it is no object'];
  if (problems.length > 0) throw new Error(`cannot read ticket ${id}: ${problems.join('; ')}`);
  const read = document as TrackerTicket;
  if (String(read.number) !== id)
    throw new Error(`asked for ticket ${id}, but the answer is about ticket ${read.number}`);
  if (PULL_REQUEST_URL.test(read.url ?? '')) throw new PullRequestError(id);
  return read;
}

export function ticketFrom(document: unknown, id: string): Ticket {
  const read = answerAbout(document, id);
  return {
    id: String(read.number),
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
    ownComments: ownCommentsOf(read.comments),
  };
}
