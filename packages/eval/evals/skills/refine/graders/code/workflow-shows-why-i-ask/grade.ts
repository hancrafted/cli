import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasWhyIAskLine, hasWhyIAskUnderRecommendation } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  // SETUP
  const misplaced = 'no Why I ask line sits directly under the Recommendation line of its question';
  const missing = 'output has no Why I ask line';

  // CHECK
  const underRecommendation = hasWhyIAskUnderRecommendation(output);

  // VERDICT
  if (underRecommendation)
    return verdict(true, 'a question has its Why I ask line directly under its Recommendation line');
  return verdict(false, hasWhyIAskLine(output) ? misplaced : missing);
};

export default grade;
