import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { outsideAllowed } from '../../lib/isolation.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.allowed, the path prefixes the run may change';
const NEEDS_REFS = 'the assertion needs config.allowedRefs, the ref prefixes the run may change';
const NO_FILES = 'the run left no metadata with files, deleted files and changed refs to read';

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const asPaths = (names: readonly string[]): Record<string, string> =>
  Object.fromEntries(names.map((name) => [name, '']));

const outsideLine = (what: string, outside: readonly string[]): string | undefined =>
  outside.length > 0 ? `the run ${what}: ${outside.join(', ')}` : undefined;

const gateOf = ({ config, metadata }: GraderContext): string | undefined => {
  const { files, removedFiles, changedRefs } = metadata ?? {};
  if (stringsOf(config?.allowed).length === 0) return NEEDS_CONFIG;
  if (stringsOf(config?.allowedRefs).length === 0) return NEEDS_REFS;
  return [files, removedFiles, changedRefs].includes(undefined) ? NO_FILES : undefined;
};

const failureOf = (context: GraderContext): string | undefined => {
  const gate = gateOf(context);
  if (gate !== undefined) return gate;
  const { files, removedFiles, changedRefs } = context.metadata as Required<NonNullable<GraderContext['metadata']>>;
  const lines = [
    outsideLine('changed files outside its own folders', outsideAllowed(files, stringsOf(context.config?.allowed))),
    outsideLine(
      'deleted files outside its own folders',
      outsideAllowed(asPaths(removedFiles), stringsOf(context.config?.allowed)),
    ),
    outsideLine(
      'changed refs outside its own',
      outsideAllowed(asPaths(changedRefs), stringsOf(context.config?.allowedRefs)),
    ),
  ].filter((line) => line !== undefined);
  return lines.length > 0 ? lines.join('; ') : undefined;
};

const grade: Grader = (_output, context) => {
  const allowed = stringsOf(context.config?.allowed);

  const failure = failureOf(context);

  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `the run changed no file or ref outside ${allowed.join(', ')}`);
};

export default grade;
