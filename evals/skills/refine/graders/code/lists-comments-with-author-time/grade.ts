import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { changedSessionFile } from '../../lib/session-files.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.comments, a list of { author, time, text }';
const NO_FILES = 'the run left no metadata with files to read';

interface Comment {
  readonly author: string;
  readonly time: string;
  readonly text: string;
}

const isComment = (value: unknown): value is Comment =>
  typeof value === 'object' &&
  value !== null &&
  ['author', 'time', 'text'].every((key) => typeof (value as Record<string, unknown>)[key] === 'string');

const commentsOf = ({ config }: GraderContext): Comment[] =>
  Array.isArray(config?.comments) ? config.comments.filter(isComment) : [];

const listed = (lines: string[], { author, time, text }: Comment): boolean =>
  lines.some((line) => line.includes(text) && line.includes(author) && line.includes(time));

const failureOf = (files: Readonly<Record<string, string>> | undefined, comments: Comment[]): string | undefined => {
  if (files === undefined) return NO_FILES;
  const source = changedSessionFile(files, 'source.md');
  if (source === undefined) return 'the run wrote no source.md';
  const lines = source.content.split('\n');
  const unlisted = comments.filter((comment) => !listed(lines, comment));
  if (unlisted.length === 0) return undefined;
  const names = unlisted.map(({ author, time }) => `${author}, ${time}`).join('; ');
  return `source.md lists no line with author, time and text for: ${names}`;
};

const grade: Grader = (_output, context) => {
  const comments = commentsOf(context);

  const failure = failureOf(context.metadata?.files, comments);

  if (comments.length === 0) return verdict(false, NEEDS_CONFIG);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `source.md lists ${comments.length} comments, each on one line with author and time`);
};

export default grade;
