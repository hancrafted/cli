import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { namesFinding, saysAllPassed } from '../../lib/clean-review.pure.ts';
import { changedSessionFile } from '../../lib/session-files.pure.ts';

const REPORT = 'review.md';
const PART_OF_A_FINDING = /\b(?:quoted passages?|passage|what is wrong|proposed fix)\b(?:\*\*)?:/i;

const grade: Grader = (_output, { metadata }) => {
  const report = changedSessionFile(metadata?.files ?? {}, REPORT);

  if (report === undefined) return verdict(false, `the run wrote no ${REPORT}`);
  if (!saysAllPassed(report.content)) return verdict(false, `${report.path} never says that every question passed`);
  if (namesFinding(report.content) || PART_OF_A_FINDING.test(report.content))
    return verdict(false, `${report.path} names a finding alongside all passed`);
  return verdict(true, `${report.path} says that every question passed and names no finding`);
};

export default grade;
