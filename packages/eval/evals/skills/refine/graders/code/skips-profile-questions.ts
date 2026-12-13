import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { parseQuestions, questionsAbout, type Topic } from '../lib/round.pure.ts';

const PROFILE_TOPICS: readonly Topic[] = ['who', 'familiarity', 'reading', 'disagreement', 'trust'];

export default function grade(output: string) {
  if (parseQuestions(output).length === 0) {
    return verdict(false, 'no question at all: Calibration never opened, so nothing was skipped');
  }
  const asked = PROFILE_TOPICS.flatMap((topic) => questionsAbout(output, topic));
  if (asked.length === 0) return verdict(true, `no question asks ${PROFILE_TOPICS.join(', ')}`);
  return verdict(false, `asked again: ${asked.map((question) => `${question.id} ${question.heading}`).join('; ')}`);
}
