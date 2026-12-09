import { verdict } from '../../questions.pure.ts';
import { WHY_I_ASK_LINE } from './workflow-lines.pure.ts';

export default function grade(output: string) {
  const shown = WHY_I_ASK_LINE.test(output);
  return verdict(!shown, shown ? 'output has a Why I ask line' : 'output has no Why I ask line');
}
