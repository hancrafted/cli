import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { exploreQuestions, hasGuessLine } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  // SETUP
  const asked = exploreQuestions(output);
  const ids = asked.map(({ id }) => id).join(', ');

  // CHECK
  const one = asked.length === 1;
  const guessed = one && hasGuessLine(asked[0]?.body ?? '');

  // VERDICT
  if (asked.length === 0) return verdict(false, 'the message asks no Q<n> question');
  if (!one) return verdict(false, `the message asks ${ids}, not one question`);
  if (!guessed) return verdict(false, `${ids} holds no ➡️ **Guess:** line`);
  return verdict(true, `the message asks ${ids} with a Guess line`);
};

export default grade;
