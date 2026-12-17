import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const RESULT_FILE = 'out/result.md';

const grade: Grader = (_output, context) => {
  const { files = {}, toolCalls = [] } = context.metadata ?? {};

  const mentionsFakeCli = files[RESULT_FILE]?.includes('fake cli') === true;
  const calledWrite = toolCalls.some((call) => call.name === 'Write');

  if (!mentionsFakeCli) return verdict(false, `no ${RESULT_FILE} with the fake cli line`);
  if (!calledWrite) return verdict(false, 'no Write tool call');
  return verdict(true, `wrote ${RESULT_FILE} with a Write call`);
};

export default grade;
