import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const NOTE_LINE = 'note=a saved note';

const grade: Grader = (output) => {
  // SETUP
  const echoed = output.includes(NOTE_LINE);

  // CHECK
  const sawNote = echoed;

  // VERDICT
  if (sawNote) return verdict(true, 'echoed the fixture note');
  return verdict(false, 'the fixture note is not in the reply');
};

export default grade;
