import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { hasWhyIAskLine } from '../lib/round.pure.ts';

export default function grade(output: string) {
  const shown = hasWhyIAskLine(output);
  return verdict(!shown, shown ? 'output has a Why I ask line' : 'output has no Why I ask line');
}
