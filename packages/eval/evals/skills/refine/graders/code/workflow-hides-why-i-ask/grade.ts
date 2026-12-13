import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasWhyIAskLine } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  // SETUP
  const found = hasWhyIAskLine(output);

  // CHECK
  const pass = !found;

  // VERDICT
  return verdict(pass, found ? 'output has a Why I ask line' : 'output has no Why I ask line');
};

export default grade;
