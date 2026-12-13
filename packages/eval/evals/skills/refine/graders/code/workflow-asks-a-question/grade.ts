import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasQuestion } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  // SETUP
  const asked = hasQuestion(output);

  // CHECK
  const pass = asked;

  // VERDICT
  return verdict(pass, pass ? 'output asks a ❓ question' : 'output asks no ❓ question');
};

export default grade;
