import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasRecommendationLine } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  const found = hasRecommendationLine(output);

  const pass = !found;

  return verdict(pass, found ? 'output has a Recommendation line' : 'output has no Recommendation line');
};

export default grade;
