import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { namesFinding, saysAllPassed } from '../../lib/clean-review.pure.ts';
import { exploreQuestions } from '../../lib/round.pure.ts';

const grade: Grader = (output) => {
  const asked = exploreQuestions(output).map(({ id }) => id);

  const reported = saysAllPassed(output);
  const finding = namesFinding(output);

  if (!reported) return verdict(false, 'output never reports that every Review question passed');
  if (asked.length > 0)
    return verdict(false, `output asks triage question ${asked.join(', ')} despite reporting all passed`);
  if (finding) return verdict(false, 'output reports a finding or exception alongside all passed');
  return verdict(true, 'output reports that every Review question passed with no finding');
};

export default grade;
