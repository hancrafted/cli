import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasRecommendationLine, parseQuestions, recommendedOptions, type Question } from '../../lib/round.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.key, the ticket key of the Source';
const UPDATES = /\bupdat/i;
const CREATES = /\b(?:new|create|another)\b/i;

const textOf = ({ heading, body }: Question): string => `${heading}\n${body}`;

const asksBoth = (question: Question, key: string): boolean => {
  const text = textOf(question);
  return [text.includes(key), UPDATES.test(text), CREATES.test(text)].every(Boolean);
};

const recommendsNew = (question: Question): boolean => {
  const picked = recommendedOptions(question);
  return picked.length > 0 && !picked.some((option) => UPDATES.test(option));
};

const failureOf = (asking: readonly Question[], key: string): string | undefined => {
  const [first] = asking;
  if (first === undefined) return `no question offers to update ${key} or to create a new ticket`;
  if (!asking.some(({ body }) => hasRecommendationLine(body))) {
    return `${first.id} offers update or new for ${key} without a recommendation`;
  }
  return asking.every(recommendsNew) ? `${first.id} recommends a new ticket for the existing ticket ${key}` : undefined;
};

const grade: Grader = (output, { config }) => {
  const key = typeof config?.key === 'string' ? config.key : '';
  const asking = parseQuestions(output).filter((question) => asksBoth(question, key));

  const failure = failureOf(asking, key);

  if (key === '') return verdict(false, NEEDS_CONFIG);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `${asking[0]?.id} asks whether to update ${key} or create a new ticket, with a recommendation`);
};

export default grade;
