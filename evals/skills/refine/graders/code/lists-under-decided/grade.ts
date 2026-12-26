import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { decidedItems, namesRecommendation } from '../../lib/reply.pure.ts';

const NEEDS_QUESTION = 'the assertion needs config.question, the id of the question the round must list as decided';

const questionOf = ({ config }: GraderContext): string => (typeof config?.question === 'string' ? config.question : '');

const grade: Grader = (output, context) => {
  const question = questionOf(context);
  const items = question === '' ? [] : decidedItems(output, question);

  const withRecommendation = items.some(namesRecommendation);

  if (question === '') return verdict(false, NEEDS_QUESTION);
  if (items.length === 0) return verdict(false, `${question} is not listed under Decided without asking`);
  if (!withRecommendation) return verdict(false, `${question} is listed without naming the recommendation`);
  return verdict(true, `${question} is listed under Decided without asking with its recommendation`);
};

export default grade;
