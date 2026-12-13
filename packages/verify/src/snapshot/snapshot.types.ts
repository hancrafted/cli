export interface SnapshotTree {
  base: string;
  tree: string;
}

export interface PushLine {
  local: string;
  remoteRef: string;
}

export interface PushedCommit {
  commit: string;
  refs: string[];
}

export type Blobs = Readonly<Record<string, string>>;

export interface WorktreeOwner {
  pid: number;
  start: string | undefined;
  startUtc: string | undefined;
}

export interface OwnerNow {
  alive: boolean;
  startUtc: string | undefined;
}
