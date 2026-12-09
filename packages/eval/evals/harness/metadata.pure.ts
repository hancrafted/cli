import path from 'node:path';
import type { AgentResult } from './ports.ts';

/** What the provider returns as promptfoo `metadata`, so a code grader reads `context.metadata`. */
export const runMetadata = ({ toolCalls, files, exitCode, stderr, timedOut }: AgentResult) => ({
  toolCalls,
  files,
  exitCode,
  stderr,
  timedOut,
});

/** A case's `vars.fixture` names a folder under the skill's `fixtures/`; it cannot leave that folder. */
export function fixtureFolder(skillFolder: string, name: string): string {
  const folder = path.join(skillFolder, 'fixtures');
  const resolved = path.resolve(folder, name);
  if (name === '' || path.isAbsolute(name) || !resolved.startsWith(`${folder}${path.sep}`)) {
    throw new Error(`fixture "${name}" must name a folder under ${folder}`);
  }
  return resolved;
}
