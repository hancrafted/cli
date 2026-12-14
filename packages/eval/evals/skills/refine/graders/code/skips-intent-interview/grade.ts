import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { exploreQuestions, hasGuessLine, hasHypothesisLine } from '../../lib/round.pure.ts';

const EXPLORE_HEADING = /^#{1,6}[ \t]+Phase 3\b/m;

const beforeExplore = (output: string): string => {
  const start = output.search(EXPLORE_HEADING);
  return start === -1 ? output : output.slice(0, start);
};

const grade: Grader = (output) => {
  // SETUP
  const earlyQuestions = exploreQuestions(beforeExplore(output)).map(({ id }) => id);
  const interviewLines = [
    { label: 'a HYPOTHESIS: line', found: hasHypothesisLine(output) },
    { label: 'a ➡️ **Guess:** line', found: hasGuessLine(output) },
    { label: `question ${earlyQuestions.join(', ')} before the Explore heading`, found: earlyQuestions.length > 0 },
  ];

  // CHECK
  const found = interviewLines.filter((line) => line.found).map((line) => line.label);

  // VERDICT
  if (found.length > 0) return verdict(false, `the round runs the Intent interview: it holds ${found.join(' and ')}`);
  return verdict(true, 'the round holds no HYPOTHESIS or Guess line and asks nothing before Explore');
};

export default grade;
