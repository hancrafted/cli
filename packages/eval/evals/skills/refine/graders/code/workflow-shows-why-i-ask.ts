import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { hasWhyIAskLine } from '../lib/round.pure.ts';

export default function grade(output: string) {
  const pass = hasWhyIAskLine(output);
  return verdict(pass, pass ? 'output has a Why I ask line' : 'output has no Why I ask line');
}
