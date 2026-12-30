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
import type { ShapeCheck } from '../config/shape.types.ts';
import { PullRequestError } from './tracker-error.pure.ts';
import { isTriageComment, ticketHashIn } from './triage-comment.pure.ts';
import type { TrackerState, TrackerTicket } from './ticket-json.types.ts';
import type { OwnComments, Ticket, TicketState } from './ticket.types.ts';

export const STATE_FIELDS = 'number,labels,state,stateReason,closedAt,updatedAt';

export const TICKET_FIELDS = `${STATE_FIELDS},title,body,author,comments,url`;

const PULL_REQUEST_URL = /\/pull\/[0-9]+$/;

const COMMENT_ID = /#issuecomment-(\d+)$/;

const author: ShapeCheck = (value, path) =>
  value === null ? [] : objectOf({ required: { login: anyText }, othersAllowed: true })(value, path);

const comment = objectOf({
  required: { createdAt: filledText, body: anyText },
  optional: { author, url: filledText, viewerDidAuthor: trueOrFalse },
  othersAllowed: true,
});

type TrackerComment = TrackerTicket['comments'][number];

const isOurs = ({ body, viewerDidAuthor }: TrackerComment): boolean =>
  viewerDidAuthor === true && isTriageComment(body);

function toldBy({ author, body }: TrackerComment): Pick<OwnComments, 'author' | 'ticketHash'> {
  const ticketHash = ticketHashIn(body);
  return {
    ...(author?.login === undefined ? {} : { author: author.login }),
    ...(ticketHash === undefined ? {} : { ticketHash }),
  };
}

function ownCommentsOf(comments: readonly TrackerComment[]): OwnComments {
  const own = comments
    .filter((each) => isOurs(each))
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  const newest = own.at(-1);
  if (newest === undefined) return { count: 0 };
  const id = COMMENT_ID.exec(newest.url ?? '')?.[1];
  if (id === undefined) throw new Error(`cannot read the id of the comment ${newest.url}`);
  return { newest: id, count: own.length, ...toldBy(newest) };
}

const textOrNull: ShapeCheck = (value, path) => (value === null ? [] : anyText(value, path));

const state = {
  required: {
    number: ticketNumber,
    labels: listOf(objectOf({ required: { name: filledText }, othersAllowed: true })),
    state: filledText,
    updatedAt: filledText,
  },
  optional: { stateReason: textOrNull, closedAt: textOrNull },
};

const ticketShape = objectOf({
  required: { ...state.required, title: filledText, body: anyText, comments: listOf(comment) },
  optional: { ...state.optional, author, url: anyText },
  othersAllowed: true,
});

const stateShapes = listOf(objectOf({ ...state, othersAllowed: true }));

const filled = (text: string | null | undefined): text is string => text !== null && text !== undefined && text !== '';

const stateOf = (read: TrackerState): TicketState => ({
  id: String(read.number),
  labels: read.labels.map((label) => label.name),
  open: read.state.toUpperCase() === 'OPEN',
  updatedAt: read.updatedAt,
  ...(filled(read.stateReason) ? { closedAs: read.stateReason.toLowerCase().replaceAll('_', ' ') } : {}),
  ...(filled(read.closedAt) ? { closedAt: Date.parse(read.closedAt) } : {}),
});

export function statesFrom(document: unknown): readonly TicketState[] {
  const problems = stateShapes(document, 'answer');
  if (problems.length > 0) throw new Error(`cannot read the answer of gh: ${problems.join('; ')}`);
  return (document as readonly TrackerState[]).map(stateOf);
}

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
    ...stateOf(read),
    title: read.title,
    body: read.body,
    author: read.author?.login ?? '',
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
