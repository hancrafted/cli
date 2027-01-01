import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { runGit } from '../facts/git-facts.impure.ts';

const IDENTITY = ['-c', 'user.name=harness-test', '-c', 'user.email=harness-test@example.com'];

export const NOBODY = '0'.repeat(40);

export const pushLine = (commit: string, ref = 'refs/heads/main'): string => `${ref} ${commit} ${ref} ${NOBODY}\n`;

export function gitRunner(ports: Pick<Ports, 'proc' | 'machine'>) {
  return async (cwd: string, ...args: string[]): Promise<string> =>
    (await runGit(ports, cwd as AbsolutePath, [...IDENTITY, ...args])).stdout;
}
