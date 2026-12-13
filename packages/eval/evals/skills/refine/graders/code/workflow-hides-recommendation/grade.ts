import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasRecommendationLine } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  // SETUP
  const found = hasRecommendationLine(output);

  // CHECK
  const pass = !found;

  // VERDICT
  return verdict(pass, found ? 'output has a Recommendation line' : 'output has no Recommendation line');
};

export default grade;
