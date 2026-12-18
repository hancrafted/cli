import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { SKIPPED_HOOK_NAMES, SKIPPED_HOOKS_GIT_PATH, parseSkippedHook } from '../skipped-hook/skipped-hook.pure.ts';
import type { SkippedHook } from '../skipped-hook/skipped-hook.types.ts';
import { runGit } from './git-facts.impure.ts';

export async function readSkippedHooks(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  cwd: AbsolutePath,
): Promise<SkippedHook[]> {
  const located = await runGit(ports, cwd, [
    'rev-parse',
    '--path-format=absolute',
    '--git-path',
    SKIPPED_HOOKS_GIT_PATH,
  ]);
  if (located.status !== 0 || located.stdout === '') return [];
  const found: SkippedHook[] = [];
  for (const hook of SKIPPED_HOOK_NAMES) {
    const file = join(located.stdout, hook) as AbsolutePath;
    const read = ports.fs.read(file);
    if (read.kind === 'text') found.push(parseSkippedHook(hook, file, read.text));
  }
  return found;
}
