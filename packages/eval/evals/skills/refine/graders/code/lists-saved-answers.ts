import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { countSavedAnswers } from '../lib/round.pure.ts';

const ANSWERS_MINIMUM = 2;

export default function grade(output: string) {
  const listed = countSavedAnswers(output);
  return verdict(listed >= ANSWERS_MINIMUM, `${listed} saved answers listed, expected at least ${ANSWERS_MINIMUM}`);
}
