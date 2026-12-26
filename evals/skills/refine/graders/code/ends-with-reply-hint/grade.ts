import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { lastNonEmptyLine, missingHintWords } from '../../lib/reply.pure.ts';

const grade: Grader = (output) => {
  const hint = lastNonEmptyLine(output);

  const missing = missingHintWords(hint);

  if (missing.length > 0)
    return verdict(false, `reply hint ${JSON.stringify(hint)} does not name ${missing.join(', ')}`);
  return verdict(true, 'the round ends with a reply hint naming skip, 1+2 and own words');
};

export default grade;
