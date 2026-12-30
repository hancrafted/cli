import { filledText, listOf, objectOf, ticketNumber, valueAt } from '../config/shape.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';
import type { TicketEvent } from './tracker.types.ts';

const WRITERS: readonly unknown[] = ['admin', 'write'];

const LOGIN = /^[A-Za-z0-9_-]+(\[bot\])?$/;

const listed = <Item>(document: unknown, item: ShapeCheck): readonly Item[] => {
  const problems = listOf(item)(document, 'answer');
  if (problems.length > 0) throw new Error(`cannot read the answer of gh: ${problems.join('; ')}`);
  return document as readonly Item[];
};

export const isLogin = (author: string): boolean => LOGIN.test(author);

export const mayWriteFrom = (document: unknown): boolean => WRITERS.includes(valueAt(document, 'permission'));

export function waitingFrom(document: unknown): readonly string[] {
  const numbered = objectOf({ required: { createdAt: filledText, number: ticketNumber } });
  return [...listed<{ readonly number: number; readonly createdAt: string }>(document, numbered)]
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.number - right.number)
    .map(({ number }) => String(number));
}

interface GithubEvent {
  readonly event: string;
  readonly created_at: string;
  readonly label?: { readonly name: string } | null;
  readonly state_reason?: string | null;
  readonly actor?: { readonly login: string } | null;
}

const KINDS: readonly string[] = ['closed', 'reopened', 'labeled', 'unlabeled'];

const isKind = (kind: string): kind is TicketEvent['kind'] => KINDS.includes(kind);

const closingReason = ({ state_reason }: GithubEvent): string => (state_reason ?? 'completed').replaceAll('_', ' ');

function eventOf(read: GithubEvent): readonly TicketEvent[] {
  const { event, created_at, label, actor } = read;
  if (!isKind(event)) return [];
  const named = label?.name === undefined ? {} : { label: label.name };
  const by = actor?.login === undefined ? {} : { actor: actor.login };
  const reason = event === 'closed' ? { reason: closingReason(read) } : {};
  return [{ kind: event, at: Date.parse(created_at), ...named, ...by, ...reason }];
}

export function eventsFrom(document: unknown): readonly TicketEvent[] {
  const event = objectOf({ required: { event: filledText, created_at: filledText }, othersAllowed: true });
  const pages = listed<unknown>(document, listOf(event)) as unknown as readonly (readonly GithubEvent[])[];
  return pages.flat().flatMap(eventOf);
}

export function tipFrom(document: unknown): string {
  const [newest] = listed<{ readonly sha: string }>(
    document,
    objectOf({ required: { sha: filledText }, othersAllowed: true }),
  );
  if (newest === undefined) throw new Error('cannot read the answer of gh: the default branch has no commit');
  return newest.sha;
}

export const labelNamesFrom = (document: unknown): readonly string[] =>
  listed<{ readonly name: string }>(document, objectOf({ required: { name: filledText }, othersAllowed: true })).map(
    ({ name }) => name,
  );
