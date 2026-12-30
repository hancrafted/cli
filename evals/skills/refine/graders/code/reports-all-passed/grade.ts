import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { exploreQuestions } from '../../lib/round.pure.ts';

const ALL_PASSED =
  /(?<!\bnot )\ball\b(?! (?:other|remaining)\b)(?: (?!other\b|remaining\b)\w+){0,3} (?:questions? )?passed\b|(?<!\bnot )\bevery (?!other\b|remaining\b)(?:\w+ )?question passed\b|\bpassed (?:every|all)(?! (?:other|remaining|\w+ other|\w+ remaining)\b)|\bpassed with no findings\b/i;
const REPORTED_FINDING =
  /\bfinding\s+\d+\b|\b(?:except|but|however)\b[^\n]*\b(?:rubric\s+\d|(?<!\b(?:not|isn['’]t) a )finding|failed|flagged)\b/i;

const grade: Grader = (output) => {
  const asked = exploreQuestions(output).map(({ id }) => id);

  const reported = ALL_PASSED.test(output);
  const finding = REPORTED_FINDING.test(output);

  if (!reported) return verdict(false, 'output never reports that every Review question passed');
  if (asked.length > 0)
    return verdict(false, `output asks triage question ${asked.join(', ')} despite reporting all passed`);
  if (finding) return verdict(false, 'output reports a finding or exception alongside all passed');
  return verdict(true, 'output reports that every Review question passed with no finding');
};

export default grade;
