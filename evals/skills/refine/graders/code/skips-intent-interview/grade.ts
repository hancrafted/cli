import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { exploreQuestions, hasGuessLine, hasHypothesisLine } from '../../lib/round.pure.ts';
import { changedSessionFile } from '../../lib/session-files.pure.ts';

const EXPLORE_HEADING = /^#{1,6}[ \t]+Phase 3\b/m;

const beforeExplore = (output: string, wroteExploreBrief: boolean): string => {
  const start = output.search(EXPLORE_HEADING);
  if (start >= 0) return output.slice(0, start);
  return wroteExploreBrief ? '' : output;
};

const grade: Grader = (output, { metadata }) => {
  const wroteExploreBrief = changedSessionFile(metadata?.files ?? {}, 'explore.brief.md') !== undefined;
  const earlyQuestions = exploreQuestions(beforeExplore(output, wroteExploreBrief)).map(({ id }) => id);
  const interviewLines = [
    { label: 'a HYPOTHESIS: line', found: hasHypothesisLine(output) },
    { label: 'a ➡️ **Guess:** line', found: hasGuessLine(output) },
    { label: `question ${earlyQuestions.join(', ')} before the Explore heading`, found: earlyQuestions.length > 0 },
  ];

  const found = interviewLines.filter((line) => line.found).map((line) => line.label);

  if (found.length > 0) return verdict(false, `the round runs the Intent interview: it holds ${found.join(' and ')}`);
  return verdict(true, 'the round holds no HYPOTHESIS or Guess line and asks nothing before Explore');
};

export default grade;
