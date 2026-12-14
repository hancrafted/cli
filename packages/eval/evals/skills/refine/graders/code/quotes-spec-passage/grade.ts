import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const NEEDS_PASSAGE = 'the assertion needs config.passage, the spec.md text a finding must quote';

const normalised = (text: string): string => text.replace(/\s+/g, ' ').trim();

const grade: Grader = (output, { config }) => {
  // SETUP
  const passage = normalised(typeof config?.passage === 'string' ? config.passage : '');

  // CHECK
  const quoted = normalised(output).includes(passage);

  // VERDICT
  if (passage === '') return verdict(false, NEEDS_PASSAGE);
  return quoted
    ? verdict(true, `output quotes "${passage}"`)
    : verdict(false, `output does not quote "${passage}" verbatim`);
};

export default grade;
