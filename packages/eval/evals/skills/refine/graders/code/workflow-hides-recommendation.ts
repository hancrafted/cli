import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { hasRecommendationLine } from '../lib/round.pure.ts';

export default function grade(output: string) {
  const shown = hasRecommendationLine(output);
  return verdict(!shown, shown ? 'output has a Recommendation line' : 'output has no Recommendation line');
}
