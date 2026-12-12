export type HostEntryKind = 'directory' | 'file' | 'symlink' | 'other';

export interface HostEntry {
  name: string;
  kind: HostEntryKind;
}

export type HostRead = { kind: 'text'; text: string } | { kind: 'failed'; errorCode: string | undefined };
