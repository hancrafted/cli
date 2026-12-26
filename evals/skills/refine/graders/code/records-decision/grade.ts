import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { decisionLine } from '../../lib/reply.pure.ts';
import { changedSessionFile } from '../../lib/session-files.pure.ts';

const NEEDS_QUESTION = 'the assertion needs config.question, the id of the question decisions.md must record';
const NO_FILES = 'the run left no metadata with files to read';

const questionOf = ({ config }: GraderContext): string => (typeof config?.question === 'string' ? config.question : '');

const termsOf = ({ config }: GraderContext): string[] =>
  Array.isArray(config?.terms) ? config.terms.filter((term): term is string => typeof term === 'string') : [];

const lineOf = (files: Readonly<Record<string, string>> | undefined, question: string): string | undefined => {
  const file = files === undefined || question === '' ? undefined : changedSessionFile(files, 'decisions.md');
  return file === undefined ? undefined : decisionLine(file.content, question);
};

const missingTerms = (line: string, terms: readonly string[]): string[] =>
  terms.filter((term) => !line.toLowerCase().includes(term.toLowerCase()));

const grade: Grader = (_output, context) => {
  const question = questionOf(context);
  const files = context.metadata?.files;

  const line = lineOf(files, question);
  const missing = missingTerms(line ?? '', termsOf(context));

  if (question === '') return verdict(false, NEEDS_QUESTION);
  if (files === undefined) return verdict(false, NO_FILES);
  if (line === undefined) return verdict(false, `decisions.md holds no line for ${question}`);
  if (missing.length > 0) return verdict(false, `the ${question} line does not name ${missing.join(', ')}`);
  return verdict(true, `decisions.md records ${question}: ${line.trim()}`);
};

export default grade;
