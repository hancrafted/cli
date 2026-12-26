import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasWhyIAskLine } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  const found = hasWhyIAskLine(output);

  const pass = !found;

  return verdict(pass, found ? 'output has a Why I ask line' : 'output has no Why I ask line');
};

export default grade;
