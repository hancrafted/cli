import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { questionsAbout } from '../../lib/round.pure.ts';

const CONCERNS = ['product', 'engineering', 'verification'] as const;

const grade: Grader = (output) => {
  // SETUP
  const questions = questionsAbout(output, 'who').filter((question) => /concern/i.test(question.heading));
  const options = questions.map((question) => `${question.heading}\n${question.body}`.toLowerCase()).join('\n');

  // CHECK
  const missing = CONCERNS.filter((concern) => !options.includes(concern));

  // VERDICT
  if (questions.length === 0) return verdict(false, 'no question asks the concern');
  return missing.length === 0
    ? verdict(true, 'the concern question offers product, engineering and verification')
    : verdict(false, `the concern question lacks ${missing.join(', ')}`);
};

export default grade;
