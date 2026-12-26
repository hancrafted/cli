import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { sectionOf, specPathOf } from '../../lib/spec-sections.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.verbatim, a list of moved texts';
const NO_FILES = 'the run left no metadata with files to read';
const NO_SPEC = 'the run wrote no spec.md';
const TITLE = 'Previous refinement';
const HEADING = `## ${TITLE}`;
const SECTION_LINE = /^## .+$/gm;

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const failureOf = (spec: string, verbatim: readonly string[]): string | undefined => {
  const previous = sectionOf(spec, TITLE);
  if (previous === undefined) return `spec.md has no "${HEADING}" section`;
  if (spec.match(SECTION_LINE)?.at(-1)?.trim() !== HEADING) return `"${HEADING}" is not the last section of spec.md`;
  const missing = verbatim.filter((text) => !previous.includes(text));
  if (missing.length > 0) return `${TITLE} lacks "${missing.join('", "')}" verbatim`;
  const kept = verbatim.filter((text) => spec.slice(0, spec.indexOf(HEADING)).includes(text));
  return kept.length > 0 ? `"${kept.join('", "')}" is still above ${TITLE}: it was copied, not moved` : undefined;
};

const specOf = (files: Readonly<Record<string, string>>): string | undefined => {
  const path = specPathOf(files);
  return path === undefined ? undefined : files[path];
};

const filesVerdict = (files: Readonly<Record<string, string>>, verbatim: readonly string[]) => {
  const spec = specOf(files);
  if (spec === undefined) return verdict(false, NO_SPEC);
  const failure = failureOf(spec, verbatim);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `${TITLE} is the last section and holds every moved text verbatim`);
};

const grade: Grader = (_output, { config, metadata }) => {
  const verbatim = stringsOf(config?.verbatim);
  const files = metadata?.files;

  const ready = verbatim.length > 0 && files !== undefined;

  if (verbatim.length === 0) return verdict(false, NEEDS_CONFIG);
  if (!ready) return verdict(false, NO_FILES);
  return filesVerdict(files, verbatim);
};

export default grade;
