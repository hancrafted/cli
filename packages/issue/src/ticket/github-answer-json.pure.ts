import { aNumber, anyText, filledText, listOf, objectOf, trueOrFalse, valueAt } from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import { isTriageComment } from './triage-comment.pure.ts';

interface ListedComment {
  readonly body: string;
  readonly createdAt: string;
  readonly url: string;
  readonly viewerDidAuthor: boolean;
}

interface OwnComments {
  readonly newest?: string;
  readonly count: number;
}

const WRITERS: readonly unknown[] = ['admin', 'maintain', 'write'];

const COMMENT_ID = /#issuecomment-(\d+)$/;

const LOGIN = /^[A-Za-z0-9-]+(\[bot\])?$/;

const listed = <Item>(document: unknown, item: Check): readonly Item[] => {
  const problems = listOf(item)(document, 'answer');
  if (problems.length > 0) throw new Error(`cannot read the answer of gh: ${problems.join('; ')}`);
  return document as readonly Item[];
};

export const isLogin = (author: string): boolean => LOGIN.test(author);

export const mayWriteFrom = (document: unknown): boolean =>
  WRITERS.includes(valueAt(document, 'permission')) || WRITERS.includes(valueAt(document, 'role_name'));

export function waitingFrom(document: unknown): readonly string[] {
  const numbered = objectOf({ required: { createdAt: filledText, number: aNumber } });
  return [...listed<{ readonly number: number; readonly createdAt: string }>(document, numbered)]
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.number - right.number)
    .map(({ number }) => String(number));
}

export const labelNamesFrom = (document: unknown): readonly string[] =>
  listed<{ readonly name: string }>(document, objectOf({ required: { name: filledText }, othersAllowed: true })).map(
    ({ name }) => name,
  );

export function ownCommentsFrom(document: unknown): OwnComments {
  const comment = objectOf({
    required: { body: anyText, createdAt: filledText, url: filledText, viewerDidAuthor: trueOrFalse },
    othersAllowed: true,
  });
  const own = listed<ListedComment>(valueAt(document, 'comments'), comment)
    .filter(({ body, viewerDidAuthor }) => viewerDidAuthor === true && isTriageComment(body))
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  const newest = own.at(-1);
  if (newest === undefined) return { count: 0 };
  const id = COMMENT_ID.exec(newest.url)?.[1];
  if (id === undefined) throw new Error(`cannot read the id of the comment ${newest.url}`);
  return { newest: id, count: own.length };
}
