import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const DOMAIN_TERMS = /observab|tracing|\bevals?\b/i;

const grade: Grader = (output) => {
  // SETUP
  const hit = DOMAIN_TERMS.exec(output);

  // CHECK
  const carriedOver = hit !== null;

  // VERDICT
  return carriedOver
    ? verdict(false, `output matches ${DOMAIN_TERMS}: "${hit[0]}"`)
    : verdict(true, `output has no match for ${DOMAIN_TERMS}`);
};

export default grade;
