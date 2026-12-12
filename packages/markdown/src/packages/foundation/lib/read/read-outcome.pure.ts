import type { HostRead } from '../platform/node-host.types.ts';
import type { FileRead } from './file-read.types.ts';

const ABSENT = 'ENOENT';

export function fileReadFor(location: string, read: HostRead): FileRead {
  if (read.kind === 'text') return { kind: 'text', text: read.text };
  return read.errorCode === ABSENT ? { kind: 'absent', location } : { kind: 'unreadable', location };
}
