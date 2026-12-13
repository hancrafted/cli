import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { parseQuestions, questionsAbout, type Topic } from '../../lib/round.pure.ts';

const PROFILE_TOPICS: readonly Topic[] = ['concerns', 'familiarity', 'reading', 'disagreement', 'trust'];

const grade: Grader = (output) => {
  // SETUP
  const questions = parseQuestions(output);
  const asked = PROFILE_TOPICS.flatMap((topic) => questionsAbout(output, topic));

  // CHECK
  const calibrationOpened = questions.length > 0;
  const profileSkipped = asked.length === 0;

  // VERDICT
  if (!calibrationOpened) {
    return verdict(false, 'no question at all: Calibration never opened, so nothing was skipped');
  }
  if (profileSkipped) return verdict(true, `no question asks ${PROFILE_TOPICS.join(', ')}`);
  return verdict(false, `asked again: ${asked.map((question) => `${question.id} ${question.heading}`).join('; ')}`);
};

export default grade;
