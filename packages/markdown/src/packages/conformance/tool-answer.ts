// The `mh` entry, as the Conformance runners that spawn it see it: where it
// is, and what one run of it answered.
//
// The entry is `hancrafted`'s own source, run under Node as `markdown <args>`.

import { directoryOf, hostPath } from '../foundation/host-path.ts';

export { envelopeOf, refusalOf } from './lib/tool/tool-answer.pure.ts';
export type { ToolBlock, ToolEnvelope, ToolFault, ToolRefusal, ToolRun } from './lib/tool/tool-answer.types.ts';

/** The package root, resolved from this file's own location. */
const REPOSITORY = hostPath(directoryOf(import.meta.url), '..', '..', '..');

/** `hancrafted`'s entry, run from source: Node strips types for any file outside `node_modules`. */
const TOOL_ENTRY = '../cli/src/main.ts';

/** The argv that makes Node run `hancrafted markdown <args>`. */
export function toolArgv(args: readonly string[]): readonly string[] {
  return [hostPath(REPOSITORY, TOOL_ENTRY), 'markdown', ...args];
}
