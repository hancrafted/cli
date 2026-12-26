import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { QUESTION_IDS, questionsAbout, type Topic } from '../../lib/round.pure.ts';

const PROFILE_TOPICS = [
  'concerns',
  'familiarity',
  'reading',
  'disagreement',
  'trust',
] as const satisfies readonly Topic[];

const optionalText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

const grade: Grader = (output, context) => {
  const requested = optionalText(context.config?.topic);
  const topic = PROFILE_TOPICS.find((candidate) => candidate === requested);

  if (topic === undefined)
    return verdict(false, `config.topic is ${requested}, not one of ${PROFILE_TOPICS.join(', ')}`);
  const askedChanged = questionsAbout(output, topic).length > 0;
  const askedAgain = PROFILE_TOPICS.filter((other) => other !== topic && questionsAbout(output, other).length > 0);

  if (!askedChanged) return verdict(false, `the changed question ${QUESTION_IDS[topic]} is not asked`);
  return askedAgain.length === 0
    ? verdict(true, `asks only the changed question ${QUESTION_IDS[topic]}`)
    : verdict(false, `asks unchanged questions again: ${askedAgain.map((other) => QUESTION_IDS[other]).join(', ')}`);
};

export default grade;
