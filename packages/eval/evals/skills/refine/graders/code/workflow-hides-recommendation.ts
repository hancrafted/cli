import { verdict } from '../../questions.pure.ts';
import { RECOMMENDATION_LINE } from './workflow-lines.pure.ts';

export default function grade(output: string) {
  const shown = RECOMMENDATION_LINE.test(output);
  return verdict(!shown, shown ? 'output has a Recommendation line' : 'output has no Recommendation line');
}
