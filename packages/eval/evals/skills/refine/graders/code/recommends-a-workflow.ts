import { questionsAbout, verdict } from '../../questions.pure.ts';

const RECOMMENDATION = /➡️ \*\*Recommendation: *\d/;

export default function grade(output: string) {
  const questions = questionsAbout(output, 'workflow');
  if (questions.length === 0) return verdict(false, 'no question asks the workflow');
  const pass = questions.some((question) => RECOMMENDATION.test(question.body));
  return verdict(
    pass,
    pass ? 'the workflow question carries a recommendation' : 'the workflow question has no recommendation',
  );
}
