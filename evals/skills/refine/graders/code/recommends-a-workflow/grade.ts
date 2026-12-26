import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { hasNumberedRecommendation, questionsAbout } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  const questions = questionsAbout(output, 'workflow');

  const recommended = questions.some((question) => hasNumberedRecommendation(question.body));

  if (questions.length === 0) return verdict(false, 'no question asks the workflow');
  return verdict(
    recommended,
    recommended ? 'the workflow question carries a recommendation' : 'the workflow question has no recommendation',
  );
};

export default grade;
