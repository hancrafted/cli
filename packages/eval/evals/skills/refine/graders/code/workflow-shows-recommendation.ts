import { verdict } from '../../questions.pure.ts';
import { RECOMMENDATION_LINE } from './workflow-lines.pure.ts';

export default function grade(output: string) {
  const pass = RECOMMENDATION_LINE.test(output);
  return verdict(pass, pass ? 'output has a Recommendation line' : 'output has no Recommendation line');
}
