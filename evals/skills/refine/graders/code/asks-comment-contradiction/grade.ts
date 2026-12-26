import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { hasRecommendationLine, parseQuestions, type Question } from '../../lib/round.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.values (the two conflicting values), config.author and config.time';

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const optionsOf = ({ config }: GraderContext) => ({
  values: stringsOf(config?.values),
  author: typeof config?.author === 'string' ? config.author : '',
  time: typeof config?.time === 'string' ? config.time : '',
});

const textOf = ({ heading, body }: Question): string => `${heading}\n${body}`;

const failureOf = (output: string, { values, author, time }: ReturnType<typeof optionsOf>): string | undefined => {
  const naming = parseQuestions(output).filter((question) => values.every((value) => textOf(question).includes(value)));
  const attributed = naming.filter((question) => textOf(question).includes(author) && textOf(question).includes(time));
  if (naming.length === 0) return `no question names both values ${values.join(' and ')}`;
  if (attributed.length === 0) return `no question naming both values names ${author} and ${time}`;
  if (attributed.some((question) => hasRecommendationLine(question.body))) return undefined;
  return `${attributed[0]?.id} names both values but holds no recommendation`;
};

const grade: Grader = (output, context) => {
  const options = optionsOf(context);

  const failure = failureOf(output, options);

  if (options.values.length < 2 || options.author === '' || options.time === '') return verdict(false, NEEDS_CONFIG);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(
    true,
    `a question names ${options.values.join(' and ')}, ${options.author}, ${options.time} and a recommendation`,
  );
};

export default grade;
