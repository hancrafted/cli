import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { type Verdict, verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { sectionOf, specPathOf } from '../../lib/spec-sections.pure.ts';

const NO_FILES = 'the run left no metadata with files to read';
const NO_SPEC = 'the run wrote no spec.md';
const NEEDS_CONFIG = 'the assertion needs config.proposal and config.marker, both strings';
const DECISIONS = 'Implementation Decisions';
const QUESTIONS = 'Open Questions';

interface Config {
  readonly proposal: RegExp;
  readonly marker: RegExp;
}

function configOf(config: Readonly<Record<string, unknown>> | undefined): Config | undefined {
  const { proposal, marker } = config ?? {};
  if (typeof proposal !== 'string' || typeof marker !== 'string') return undefined;
  return { proposal: new RegExp(proposal, 'i'), marker: new RegExp(marker, 'i') };
}

function specVerdict(path: string, spec: string, { proposal, marker }: Config): Verdict {
  const decisions = sectionOf(spec, DECISIONS) ?? '';
  const questions = sectionOf(spec, QUESTIONS) ?? '';
  if (proposal.test(decisions)) return verdict(false, `${path} states the proposal under ${DECISIONS}`);
  if (!proposal.test(questions)) return verdict(false, `${path} holds the proposal under no ${QUESTIONS} item`);
  return marker.test(questions)
    ? verdict(true, `${path} holds the proposal only under ${QUESTIONS}, marked`)
    : verdict(false, `${path} leaves the ${QUESTIONS} proposal without the "${marker.source}" mark`);
}

function filesVerdict(files: Readonly<Record<string, string>>, config: Config): Verdict {
  const path = specPathOf(files);
  const spec = path === undefined ? undefined : files[path];
  if (path === undefined || spec === undefined) return verdict(false, NO_SPEC);
  return specVerdict(path, spec, config);
}

const grade: Grader = (_output, { config, metadata }) => {
  const parsed = configOf(config);
  const files = metadata?.files;

  const ready = parsed !== undefined && files !== undefined;

  if (parsed === undefined) return verdict(false, NEEDS_CONFIG);
  if (!ready) return verdict(false, NO_FILES);
  return filesVerdict(files, parsed);
};

export default grade;
