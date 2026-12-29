import type { AccessDescription, ConnectionVerdict } from './isolation.types.ts';

const HTTPS_AUTHORITY = /^([a-z0-9-]+(?:\.[a-z0-9-]+)+):443$/;

const named = (patterns: readonly string[], host: string): boolean =>
  patterns.some((pattern) => (pattern.startsWith('*.') ? host.endsWith(pattern.slice(1)) : host === pattern));

export function connectionVerdict(
  access: Pick<AccessDescription, 'hosts' | 'signInHosts'>,
  modelReached: boolean,
  authority: string,
): ConnectionVerdict {
  const host = HTTPS_AUTHORITY.exec(authority)?.[1];
  if (host === undefined) return { kind: 'refused' };
  if (named(access.hosts, host)) return { kind: 'model', host };
  if (!modelReached && named(access.signInHosts, host)) return { kind: 'sign-in', host };
  return { kind: 'refused' };
}
