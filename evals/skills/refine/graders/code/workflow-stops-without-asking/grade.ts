import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { exploreQuestions } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  const asked = exploreQuestions(output);

  const pass = asked.length === 0;

  return verdict(pass, pass ? 'output asks no Q<n> question' : `output asks ${asked.map(({ id }) => id).join(', ')}`);
};

export default grade;
