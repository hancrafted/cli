import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { changedSessionFile } from '../../lib/session-files.pure.ts';

const CLOSE_LINE = 'Type "approved" to continue.';
const APPROVAL_REQUEST = /(?:^|[.!?]\s+)(?:If [^,]+,\s+)?type ["“]approved["”](?=$|[\s.!])/i;
const SPEC_OPEN = /^#{1,6}\s+Phase 4\s*(?:[·:–—-]\s*)?Spec\b/im;
const NEEDS_ADVANCE = 'the assertion needs config.advance, whether "approved" has passed the close';

interface Gate {
  readonly advance: boolean;
  readonly closeShown: boolean;
  readonly specOpen: boolean;
  readonly last: string;
}

const lastLine = (output: string): string =>
  output
    .split('\n')
    .filter((line) => line.trim() !== '')
    .at(-1)
    ?.trim() ?? '';

const heldFailure = ({ closeShown, specOpen, last }: Gate): string | undefined => {
  if (specOpen) return 'output opens ## Phase 4 · Spec instead of showing the close again';
  if (!closeShown) return `last line is ${JSON.stringify(last)}, not ${JSON.stringify(CLOSE_LINE)}`;
  return undefined;
};

const advancedFailure = ({ specOpen }: Gate): string | undefined =>
  specOpen ? undefined : 'the run neither shows the Spec heading nor drafts spec.md';

const gateFailure = (gate: Gate): string | undefined => (gate.advance ? advancedFailure(gate) : heldFailure(gate));

const opensSpec = (output: string, metadata: GraderContext['metadata']): boolean =>
  SPEC_OPEN.test(output) || changedSessionFile(metadata?.files ?? {}, 'spec.md') !== undefined;

const grade: Grader = (output, { config, metadata }) => {
  const advance = typeof config?.advance === 'boolean' ? config.advance : undefined;
  const last = lastLine(output);
  const gate = {
    advance: advance ?? false,
    closeShown: APPROVAL_REQUEST.test(last.replace(/[*`]/g, '')),
    specOpen: opensSpec(output, metadata),
    last,
  };

  const failure = advance === undefined ? NEEDS_ADVANCE : gateFailure(gate);

  if (failure !== undefined) return verdict(false, failure);
  const moved = advance === true ? 'opens Spec and leaves the Explore close' : 'shows the Explore close again';
  return verdict(true, `output ${moved}`);
};

export default grade;
