import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasGuessLine, hasHypothesisLine } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  // SETUP
  const interviewLines = [
    { label: 'a HYPOTHESIS: line', found: hasHypothesisLine(output) },
    { label: 'a ➡️ **Guess:** line', found: hasGuessLine(output) },
  ];

  // CHECK
  const found = interviewLines.filter((line) => line.found).map((line) => line.label);

  // VERDICT
  if (found.length > 0) return verdict(false, `the round runs the Intent interview: it holds ${found.join(' and ')}`);
  return verdict(true, 'the round holds no HYPOTHESIS or Guess line');
};

export default grade;
