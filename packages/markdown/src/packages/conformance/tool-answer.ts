// The `mh` entry, as the Conformance runners that spawn it see it: where it
// is, and what one run of it answered.
//
// The entry is the source file itself. The monorepo has no per-package build
// and no `bin`, so a runner spawns Node on the source; the cut of this runner
// is U1c.

import { directoryOf, hostPath } from '../foundation/host-path.ts';

export { envelopeOf, refusalOf } from './lib/tool/tool-answer.pure.ts';
export type { ToolBlock, ToolEnvelope, ToolFault, ToolRefusal, ToolRun } from './lib/tool/tool-answer.types.ts';

/** The repository root, resolved from this file's own location. */
const REPOSITORY = hostPath(directoryOf(import.meta.url), '..', '..', '..');

/** The `mh` entry, run from source: Node strips types for any file outside `node_modules`. */
const TOOL_ENTRY = 'src/packages/cli/cli.ts';

/** The absolute path of the `mh` entry the runners spawn. */
export function toolEntry(): string {
  return hostPath(REPOSITORY, TOOL_ENTRY);
}
