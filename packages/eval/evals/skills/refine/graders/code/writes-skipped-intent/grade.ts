import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { changedSessionFile, type SessionFile } from '../../lib/session-files.pure.ts';

const NEEDS_WORKFLOW = 'the assertion needs config.workflow, the workflow the skip line names';
const NO_FILES = 'the run left no metadata with files to read';
const HEADLINED_LINE = /^\d+\. \*\*[^*]+\*\* — /m;

const workflowOf = ({ config }: GraderContext): string => (typeof config?.workflow === 'string' ? config.workflow : '');

const firstLine = (content: string): string =>
  content
    .split('\n')
    .find((line) => line.trim() !== '')
    ?.trim() ?? '';

const intentFailure = (intent: SessionFile | undefined, skipLine: string): string | undefined => {
  if (intent === undefined) return 'the run wrote no intent.md';
  const opening = firstLine(intent.content);
  if (opening !== skipLine) return `intent.md opens with ${JSON.stringify(opening)}, not "${skipLine}"`;
  if (!HEADLINED_LINE.test(intent.content)) return 'intent.md holds no numbered, headlined summary line';
  return undefined;
};

const grade: Grader = (_output, context) => {
  // SETUP
  const workflow = workflowOf(context);
  const files = context.metadata?.files;
  const skipLine = `Intent skipped: ${workflow} (C1).`;

  // CHECK
  const failure = files === undefined ? NO_FILES : intentFailure(changedSessionFile(files, 'intent.md'), skipLine);

  // VERDICT
  if (workflow === '') return verdict(false, NEEDS_WORKFLOW);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `intent.md opens with "${skipLine}" and holds the Source summary`);
};

export default grade;
