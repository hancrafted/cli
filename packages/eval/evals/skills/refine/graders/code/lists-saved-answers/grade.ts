import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { countSavedAnswers } from '../../lib/round.pure.ts';

const ANSWERS_MINIMUM = 2;

const grade: Grader = (output) => {
  // SETUP
  const listed = countSavedAnswers(output);

  // CHECK
  const enoughListed = listed >= ANSWERS_MINIMUM;

  // VERDICT
  return verdict(enoughListed, `${listed} saved answers listed, expected at least ${ANSWERS_MINIMUM}`);
};

export default grade;
