import type { AgentName, ProcessResult } from '@hancrafted/kernel';
import type { SignInToken } from './agent-cli.types.ts';

const TOKEN = /^[\x21-\x7e]+$/;

const INSTRUCTIONS =
  'https://github.com/hancrafted/cli/blob/main/docs/product/run-an-agent-isolated.md#create-and-store-a-token';

const TOKEN_MARKER = '[sign-in-token-removed]';

export function tokenIn({ code, stdout }: ProcessResult): string | undefined {
  const text = stdout.trim();
  return code === 0 && TOKEN.test(text) ? text : undefined;
}

export const missingToken = (agent: AgentName, { keychainService, kind }: SignInToken): string =>
  `cannot run ${agent} isolated: the keychain gave no token for the service ${keychainService}, ` +
  `because the entry is missing or empty or access was refused. It needs ${kind}. ` +
  `Store it with \`security add-generic-password -U -a "$USER" -s ${keychainService} -w\`, which asks for the token. ` +
  `See ${INSTRUCTIONS}`;

function replaceIn(value: unknown, clean: (text: string) => string): unknown {
  if (typeof value === 'string') return clean(value);
  if (Array.isArray(value)) return value.map((entry) => replaceIn(entry, clean));
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([name, entry]) => [clean(name), replaceIn(entry, clean)]));
}

export function withoutTokens<Answer>(answer: Answer, tokens: readonly string[]): Answer {
  const clean = (text: string): string => tokens.reduce((left, token) => left.replaceAll(token, TOKEN_MARKER), text);
  return replaceIn(answer, clean) as Answer;
}
