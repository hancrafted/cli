import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { questionsAbout } from '../lib/round.pure.ts';

const CONCERNS = ['product', 'engineering', 'verification'] as const;

export default function grade(output: string) {
  const questions = questionsAbout(output, 'who').filter((question) => /concern/i.test(question.heading));
  if (questions.length === 0) return verdict(false, 'no question asks the concern');
  const options = questions.map((question) => `${question.heading}\n${question.body}`.toLowerCase()).join('\n');
  const missing = CONCERNS.filter((concern) => !options.includes(concern));
  return missing.length === 0
    ? verdict(true, 'the concern question offers product, engineering and verification')
    : verdict(false, `the concern question lacks ${missing.join(', ')}`);
}
