import type { AccessDescription, ConnectionVerdict } from './isolation.types.ts';

const HTTPS_AUTHORITY = /^([a-z0-9-]+(?:\.[a-z0-9-]+)+):443$/;

export function connectionVerdict(
  access: Pick<AccessDescription, 'hosts' | 'signInHosts'>,
  modelReached: boolean,
  authority: string,
): ConnectionVerdict {
  const host = HTTPS_AUTHORITY.exec(authority)?.[1];
  if (host === undefined) return { kind: 'refused' };
  if (access.hosts.includes(host)) return { kind: 'model', host };
  if (!modelReached && access.signInHosts.includes(host)) return { kind: 'sign-in', host };
  return { kind: 'refused' };
}
