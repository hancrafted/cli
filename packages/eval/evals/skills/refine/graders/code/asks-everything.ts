import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { questionsAbout, type Topic } from '../lib/round.pure.ts';

const TOPICS: readonly Topic[] = ['workflow', 'who', 'familiarity'];

export default function grade(output: string) {
  const missing = TOPICS.filter((topic) => questionsAbout(output, topic).length === 0);
  return missing.length === 0
    ? verdict(true, `asks ${TOPICS.join(', ')}`)
    : verdict(false, `no question asks ${missing.join(', ')}`);
}
