import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasWhyIAskAfterRecommendation, hasWhyIAskLine } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  // SETUP
  const afterRecommendation = hasWhyIAskAfterRecommendation(output);
  const anywhere = hasWhyIAskLine(output);

  // CHECK
  const pass = afterRecommendation;

  // VERDICT
  if (pass) return verdict(true, 'a question has its Why I ask line after its Recommendation line');
  return verdict(
    false,
    anywhere
      ? 'every Why I ask line sits before the Recommendation line of its question, not after it'
      : 'output has no Why I ask line',
  );
};

export default grade;
