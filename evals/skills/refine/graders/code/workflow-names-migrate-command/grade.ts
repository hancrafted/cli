import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const MIGRATE_COMMAND = /\/refine migrate\b/;

const grade: Grader = (output) => {
  const named = MIGRATE_COMMAND.test(output);

  const pass = named;

  return verdict(pass, pass ? 'output names /refine migrate' : 'output does not name /refine migrate');
};

export default grade;
