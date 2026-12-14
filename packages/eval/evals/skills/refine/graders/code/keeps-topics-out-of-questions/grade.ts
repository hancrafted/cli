import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { questionsPerTopic, topicsOf } from '../../lib/topics.pure.ts';

const NEEDS_TOPICS = 'the assertion needs config.topics, a list of valid patterns the questions must leave out';

const grade: Grader = (output, { config }) => {
  // SETUP
  const patterns = topicsOf(config);

  // CHECK
  const asked = questionsPerTopic(output, patterns ?? []).filter(({ ids }) => ids.length > 0);
  const named = asked.map(({ topic, ids }) => `${topic} in ${ids.join(', ')}`).join('; ');

  // VERDICT
  if (patterns === undefined) return verdict(false, NEEDS_TOPICS);
  return asked.length === 0
    ? verdict(true, 'no Q question asks about any topic')
    : verdict(false, `questions ask about ${named}`);
};

export default grade;
