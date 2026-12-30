import { isCommentOfTheSkill } from '../ticket/skill-comment.pure.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { isTriageComment } from '../ticket/triage-comment.pure.ts';
import type { Reading } from './reading.types.ts';

export const authorsOf = ({ author, comments }: Ticket): readonly string[] => [
  ...new Set([author, ...comments.map((comment) => comment.author)]),
];

const reasonsMayBePublished = (sent: Ticket, writers: readonly string[]): boolean =>
  authorsOf(sent).every((author) => writers.includes(author));

export const withoutCommentsOfTriage = (ticket: Ticket): Ticket => ({
  ...ticket,
  comments: ticket.comments.filter(({ text }) => !isCommentOfTheSkill(text) && !isTriageComment(text)),
});

export function readingFor(ticket: Ticket, writers: readonly string[]): Reading {
  const comments = ticket.comments.filter(({ author }) => writers.includes(author));
  const sent = withoutCommentsOfTriage({ ...ticket, comments });
  return {
    ticket,
    sent,
    leftOutComments: ticket.comments.length - comments.length,
    reasonsMayBePublished: reasonsMayBePublished(sent, writers),
  };
}

export const privateReading = (ticket: Ticket): Reading => ({
  ticket,
  sent: withoutCommentsOfTriage(ticket),
  leftOutComments: 0,
  reasonsMayBePublished: false,
});

export function leftOutText(count: number): string | undefined {
  if (count === 0) return undefined;
  if (count === 1) return '1 comment by an author without write access was not sent to the agent.';
  return `${count} comments by authors without write access were not sent to the agent.`;
}
