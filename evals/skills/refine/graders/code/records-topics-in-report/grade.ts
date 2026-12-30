import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { changedSessionFile } from '../../lib/session-files.pure.ts';
import { topicsOf } from '../../lib/topics.pure.ts';

const REPORT = 'review.md';
const NEEDS_TOPICS = 'the assertion needs config.topics, a list of valid patterns the report must hold';

const grade: Grader = (_output, { config, metadata }) => {
  const patterns = topicsOf(config);

  const report = changedSessionFile(metadata?.files ?? {}, REPORT);
  const missing = (patterns ?? []).filter((pattern) => !pattern.test(report?.content ?? ''));

  if (patterns === undefined) return verdict(false, NEEDS_TOPICS);
  if (report === undefined) return verdict(false, `the run wrote no ${REPORT}`);
  return missing.length === 0
    ? verdict(true, `${report.path} holds every topic`)
    : verdict(false, `${report.path} lacks ${missing.map(({ source }) => source).join(', ')}`);
};

export default grade;
