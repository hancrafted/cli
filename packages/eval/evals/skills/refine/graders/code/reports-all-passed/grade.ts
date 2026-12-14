import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const ALL_PASSED =
  /(?<!\bnot )\ball\b(?: \w+){0,3} (?:questions? )?passed\b|\bpassed (?:every|all)\b|\bpassed with no findings\b/i;

const grade: Grader = (output) => {
  // SETUP
  const text = output;

  // CHECK
  const reported = ALL_PASSED.test(text);

  // VERDICT
  return reported
    ? verdict(true, 'output reports that every Review question passed')
    : verdict(false, 'output never reports that every Review question passed');
};

export default grade;
