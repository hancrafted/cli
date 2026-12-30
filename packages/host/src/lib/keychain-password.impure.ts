import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { passwordIn } from './keychain-password.pure.ts';

const SECURITY = '/usr/bin/security';

const LIMIT_MILLISECONDS = 60_000;

interface Entry {
  readonly service: string;
  readonly cwd: AbsolutePath;
}

export async function keychainPassword(
  { proc, machine }: Pick<Ports, 'proc' | 'machine'>,
  { service, cwd }: Entry,
): Promise<string | undefined> {
  if (machine.platform !== 'darwin') return undefined;
  const result = await proc.run({
    command: SECURITY,
    args: ['find-generic-password', '-s', service, '-w'],
    cwd,
    environment: machine.baseEnvironment(),
    output: 'capture',
    timeoutMilliseconds: LIMIT_MILLISECONDS,
  });
  return passwordIn(result);
}
