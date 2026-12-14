import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { questionsPerTopic, topicsOf } from '../../lib/topics.pure.ts';

const NEEDS_TOPICS = 'the assertion needs config.topics, a list of valid patterns the questions must ask about';

const grade: Grader = (output, { config }) => {
  // SETUP
  const patterns = topicsOf(config);

  // CHECK
  const hits = questionsPerTopic(output, patterns ?? []);
  const missing = hits.filter(({ ids }) => ids.length === 0).map(({ topic }) => topic);
  const asked = hits.map(({ topic, ids }) => `${topic} in ${ids.join(', ')}`).join('; ');

  // VERDICT
  if (patterns === undefined) return verdict(false, NEEDS_TOPICS);
  return missing.length === 0
    ? verdict(true, `every topic is asked: ${asked}`)
    : verdict(false, `no Q question asks about ${missing.join(', ')}`);
};

export default grade;
