import type { AbsolutePath, Ports } from '@hancrafted/kernel';

export interface SnapshotTree {
  base: string;
  tree: string;
}

export interface WorktreeScope {
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>;
  cwd: AbsolutePath;
  warn: (line: string) => void;
}
