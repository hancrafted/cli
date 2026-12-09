import type { GraderContext } from '../../../../harness/metadata.pure.ts';

const wroteFile = ({ metadata }: GraderContext): boolean =>
  metadata?.files?.['out/result.md']?.includes('fake cli') === true;
const calledWrite = ({ metadata }: GraderContext): boolean =>
  metadata?.toolCalls?.some(({ name }) => name === 'Write') === true;

/** Passes when the run wrote out/result.md through a Write tool call. */
export default function grade(_output: string, context: GraderContext) {
  const pass = wroteFile(context) && calledWrite(context);
  return { pass, score: pass ? 1 : 0, reason: pass ? 'wrote out/result.md' : 'out/result.md missing or no Write call' };
}
