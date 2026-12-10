import { verdict } from '../../questions.pure.ts';

const SAVED_ANSWER = /\bC\d+\b.*→/;
const ANSWERS_MINIMUM = 2;

export default function grade(output: string) {
  const listed = output.split('\n').filter((line) => SAVED_ANSWER.test(line)).length;
  return verdict(listed >= ANSWERS_MINIMUM, `${listed} saved answers listed, expected at least ${ANSWERS_MINIMUM}`);
}
