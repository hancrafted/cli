import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { changedSessionFile } from '../../lib/session-files.pure.ts';

const NEEDS_FILE = 'the assertion needs config.file, the Session-relative name the run must leave unwritten';
const NO_FILES = 'the run left no metadata with files to read';

const fileOf = ({ config }: GraderContext): string => (typeof config?.file === 'string' ? config.file : '');

const grade: Grader = (_output, context) => {
  // SETUP
  const file = fileOf(context);
  const files = context.metadata?.files;

  // CHECK
  const written = files === undefined || file === '' ? undefined : changedSessionFile(files, file);

  // VERDICT
  if (file === '') return verdict(false, NEEDS_FILE);
  if (files === undefined) return verdict(false, NO_FILES);
  if (written !== undefined) return verdict(false, `the run wrote ${written.path}`);
  return verdict(true, `the run left ${file} unwritten`);
};

export default grade;
