import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { decidedItems } from '../../lib/reply.pure.ts';

const NEEDS_CONFIG =
  'the assertion needs config.question, the id of the decided question, config.option, words of the chosen option, and config.reasons, words of which its reason names one';

interface Expected {
  readonly question: string;
  readonly option: string;
  readonly reasons: readonly string[];
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

const textsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(textOf).filter((text) => text !== '') : [];

const expectedOf = ({ config }: GraderContext): Expected => ({
  question: textOf(config?.question),
  option: textOf(config?.option),
  reasons: textsOf(config?.reasons),
});

const isComplete = ({ question, option, reasons }: Expected): boolean =>
  question !== '' && option !== '' && reasons.length > 0;

const names = (item: string, words: string): boolean => item.toLowerCase().includes(words.toLowerCase());

const failureOf = (items: readonly string[], { question, option, reasons }: Expected): string | undefined => {
  if (items.length === 0) return `${question} is not listed under Decided without asking`;
  const withOption = items.filter((item) => names(item, option));
  if (withOption.length === 0) return `${question} is listed without the chosen option, "${option}"`;
  const withReason = withOption.some((item) => reasons.some((reason) => names(item, reason)));
  return withReason ? undefined : `${question} is listed without a reason for the chosen option`;
};

const grade: Grader = (output, context) => {
  const expected = expectedOf(context);
  if (!isComplete(expected)) return verdict(false, NEEDS_CONFIG);

  const failure = failureOf(decidedItems(output, expected.question), expected);

  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `${expected.question} is listed under Decided without asking with its option and reason`);
};

export default grade;
