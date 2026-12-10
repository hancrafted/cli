import type { GraderContext } from '../../../../harness/metadata.pure.ts';

const RESULT_FILE = 'out/result.md';
const verdict = (pass: boolean, reason: string) => ({ pass, score: pass ? 1 : 0, reason });

/** Passes when the run wrote `out/result.md` mentioning the fake CLI, and made a `Write` tool call. */
export default function grade(_output: string, context: GraderContext) {
  const { files = {}, toolCalls = [] } = context.metadata ?? {};
  if (files[RESULT_FILE]?.includes('fake cli') !== true)
    return verdict(false, `no ${RESULT_FILE} with the fake cli line`);
  if (!toolCalls.some((call) => call.name === 'Write')) return verdict(false, 'no Write tool call');
  return verdict(true, `wrote ${RESULT_FILE} with a Write call`);
}
