import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { questionsAbout, type Topic } from '../../lib/round.pure.ts';

const TOPICS: readonly Topic[] = ['workflow', 'concerns', 'familiarity'];

const grade: Grader = (output) => {
  // SETUP
  const unasked = (topic: Topic): boolean => questionsAbout(output, topic).length === 0;

  // CHECK
  const missing = TOPICS.filter(unasked);

  // VERDICT
  return missing.length === 0
    ? verdict(true, `asks ${TOPICS.join(', ')}`)
    : verdict(false, `no question asks ${missing.join(', ')}`);
};

export default grade;
