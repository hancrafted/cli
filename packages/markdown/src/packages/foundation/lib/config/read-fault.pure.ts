import type { ConfigFault } from '../../../response-contract/lib/config-fault.types.ts';
import type { FileRead } from '../read/file-read.types.ts';

export function faultForUnread(found: Exclude<FileRead, { kind: 'text' }>, location: string): ConfigFault {
  const code = found.kind === 'absent' ? 'CONFIG_NOT_FOUND' : 'CONFIG_UNREADABLE';
  return { code, location };
}
