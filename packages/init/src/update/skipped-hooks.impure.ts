import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import {
  SKIPPED_HOOK_NAMES,
  SKIPPED_HOOKS_GIT_PATH,
  parseSkippedHook,
  skippedHookText,
} from '@hancrafted/verify/contract';

export async function skippedHookNotes(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  cwd: AbsolutePath,
): Promise<string[]> {
  const run = await ports.proc
    .run({
      command: 'git',
      args: ['rev-parse', '--path-format=absolute', '--git-path', SKIPPED_HOOKS_GIT_PATH],
      cwd,
      environment: ports.machine.baseEnvironment(),
      output: 'capture',
    })
    .catch(() => undefined);
  const directory = run?.code === 0 ? run.stdout.trim() : '';
  if (directory === '') return [];
  const notes: string[] = [];
  for (const hook of SKIPPED_HOOK_NAMES) {
    const file = join(directory, hook) as AbsolutePath;
    const read = ports.fs.read(file);
    if (read.kind === 'text') notes.push(`note: ${skippedHookText(parseSkippedHook(hook, file, read.text))}`);
  }
  return notes;
}
