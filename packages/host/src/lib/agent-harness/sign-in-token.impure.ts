import type { AbsolutePath, AgentName } from '@hancrafted/kernel';
import type { LaunchPorts, SignInToken, SignInVariable } from './agent-cli.types.ts';
import { keychainPassword } from '../keychain-password.impure.ts';
import { missingToken } from './sign-in-token.pure.ts';

interface Request {
  readonly agent: AgentName;
  readonly token: SignInToken | undefined;
  readonly cwd: AbsolutePath;
}

export async function signInVariable(ports: LaunchPorts, { agent, token, cwd }: Request): Promise<SignInVariable> {
  if (token === undefined) return {};
  const value = await keychainPassword(ports, { service: token.keychainService, cwd });
  if (value === undefined) throw new Error(missingToken(agent, token));
  return { [token.variable]: value };
}
