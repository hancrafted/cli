import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { hasNumberedRecommendation, questionsAbout } from '../lib/round.pure.ts';

export default function grade(output: string) {
  const questions = questionsAbout(output, 'workflow');
  if (questions.length === 0) return verdict(false, 'no question asks the workflow');
  const pass = questions.some((question) => hasNumberedRecommendation(question.body));
  return verdict(
    pass,
    pass ? 'the workflow question carries a recommendation' : 'the workflow question has no recommendation',
  );
}
