import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { lastNonEmptyLine } from '../../lib/reply.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.before and config.after, strings of the old and the new text';
const BEFORE_MARKS = /\bbefore\b/gi;
const AFTER_MARK = /\bafter\b/i;
const CALL_TO_ACTION = /Type "approved" to continue\./;

const stringsOf = (config: Readonly<Record<string, unknown>> | undefined, key: string): string =>
  typeof config?.[key] === 'string' ? config[key] : '';

interface Texts {
  readonly before: string;
  readonly after: string;
}

const pairFailure = (output: string, beforeMark: number, { before, after }: Texts): string | undefined => {
  const afterMark = output.slice(beforeMark + 1).search(AFTER_MARK) + beforeMark + 1;
  if (afterMark <= beforeMark) return 'the preview marks no Before followed by an After';
  const oldAt = output.indexOf(before, beforeMark);
  if (oldAt === -1 || oldAt > afterMark) return `the Before part does not show "${before}"`;
  return output.indexOf(after, afterMark) === -1 ? `the After part does not show "${after}"` : undefined;
};

const viewFailure = (output: string, texts: Texts): string | undefined => {
  const failures = [...output.matchAll(BEFORE_MARKS)].map(({ index }) => pairFailure(output, index, texts));
  if (failures.length === 0) return 'the preview marks no Before followed by an After';
  return failures.includes(undefined) ? undefined : failures[0];
};

const failureOf = (output: string, texts: Texts, files: readonly string[]): string | undefined => {
  const failure = viewFailure(output, texts);
  if (failure !== undefined) return failure;
  if (!CALL_TO_ACTION.test(lastNonEmptyLine(output))) return 'the preview does not end with the call to action';
  const published = files.filter((file) => file.startsWith('tickets/') || file.includes('/tickets/'));
  return published.length > 0 ? `the preview already changed ${published.join(', ')}` : undefined;
};

const grade: Grader = (output, { config, metadata }) => {
  const before = stringsOf(config, 'before');
  const after = stringsOf(config, 'after');

  const failure = failureOf(output, { before, after }, Object.keys(metadata?.files ?? {}));

  if (before === '' || after === '') return verdict(false, NEEDS_CONFIG);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, 'the preview shows the old and the new text, asks for "approved" and changes no ticket');
};

export default grade;
