import type { AbsolutePath, AgentName } from '@hancrafted/kernel';

import type { LaunchPorts, SignInToken, SignInVariable } from './agent-cli.types.ts';
import { missingToken, tokenIn } from './sign-in-token.pure.ts';

const SECURITY = '/usr/bin/security';

const KEYCHAIN_TIMEOUT_MILLISECONDS = 60_000;

interface Request {
  readonly agent: AgentName;
  readonly token: SignInToken | undefined;
  readonly cwd: AbsolutePath;
}

export async function signInVariable(
  { proc, machine }: LaunchPorts,
  { agent, token, cwd }: Request,
): Promise<SignInVariable> {
  if (token === undefined) return {};
  const result = await proc.run({
    command: SECURITY,
    args: ['find-generic-password', '-s', token.keychainService, '-w'],
    cwd,
    environment: machine.baseEnvironment(),
    output: 'capture',
    timeoutMilliseconds: KEYCHAIN_TIMEOUT_MILLISECONDS,
  });
  const value = tokenIn(result);
  if (value === undefined) throw new Error(missingToken(agent, token));
  return { [token.variable]: value };
}
