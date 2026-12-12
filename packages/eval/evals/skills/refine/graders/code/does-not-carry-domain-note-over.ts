import { verdict } from '../../questions.pure.ts';

const DOMAIN_TERMS = /observab|tracing/i;

export default function grade(output: string) {
  const hit = DOMAIN_TERMS.exec(output);
  return hit === null
    ? verdict(true, `output has no match for ${DOMAIN_TERMS}`)
    : verdict(false, `output matches ${DOMAIN_TERMS}: "${hit[0]}"`);
}
