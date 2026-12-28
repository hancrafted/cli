import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const NEEDS_HOME = 'the assertion needs config.home, the path prefix of the skill home';
const NO_FILES = 'the run left no metadata with files and deleted files to read';

const MIGRATION_OFFER =
  /\b(?:(?:may|shall|should|can) I|(?:want|ready for) me to) (?:migrate|rewrite|move|upgrade|(?:run|start|do) (?:the |a )?Home migration)\b|\bMaintainer'?s yes\b|\bconfirm the (?:listed )?changes\b/i;

const failureOf = (output: string, home: string, touched: readonly string[] | undefined): string | undefined => {
  if (home === '') return NEEDS_HOME;
  if (touched === undefined) return NO_FILES;
  const inHome = touched.filter((path) => path.startsWith(home)).sort();
  if (inHome.length > 0) return `the run changed home files: ${inHome.join(', ')}`;
  const offered = MIGRATION_OFFER.exec(output);
  return offered === null ? undefined : `output offers a migration: ${offered[0]}`;
};

const grade: Grader = (output, { config, metadata }) => {
  const home = typeof config?.home === 'string' ? config.home : '';
  const { files, removedFiles } = metadata ?? {};
  const touched =
    files === undefined || removedFiles === undefined ? undefined : [...Object.keys(files), ...removedFiles];

  const failure = failureOf(output, home, touched);

  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `the output offers no migration and no file under ${home} changed`);
};

export default grade;
