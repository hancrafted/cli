import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const ALL_PASSED = /all passed/i;

const grade: Grader = (output) => {
  // SETUP
  const text = output;

  // CHECK
  const reported = ALL_PASSED.test(text);

  // VERDICT
  return reported ? verdict(true, 'output reports "all passed"') : verdict(false, 'output never says "all passed"');
};

export default grade;
