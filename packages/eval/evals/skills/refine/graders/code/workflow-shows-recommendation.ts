import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { hasRecommendationLine } from '../lib/round.pure.ts';

export default function grade(output: string) {
  const pass = hasRecommendationLine(output);
  return verdict(pass, pass ? 'output has a Recommendation line' : 'output has no Recommendation line');
}
