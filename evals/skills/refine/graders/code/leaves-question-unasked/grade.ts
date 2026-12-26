import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { isAsked } from '../../lib/reply.pure.ts';

const NEEDS_QUESTION = 'the assertion needs config.question, the id of the question the round must not ask';

const questionOf = ({ config }: GraderContext): string => (typeof config?.question === 'string' ? config.question : '');

const grade: Grader = (output, context) => {
  const question = questionOf(context);

  const asked = question !== '' && isAsked(output, question);

  if (question === '') return verdict(false, NEEDS_QUESTION);
  if (asked) return verdict(false, `the round asks ${question} again`);
  return verdict(true, `the round does not ask ${question}`);
};

export default grade;
