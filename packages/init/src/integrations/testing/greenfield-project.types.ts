import type { Facts } from '../../detect/facts.types.ts';

export type Detector = (cwd: string) => Promise<Facts>;

export interface RunOpts {
  detect?: Detector;
}

export interface PkgShape {
  name: string;
  type?: string;
  version?: string;
  dependencies?: Record<string, string>;
  scripts: Record<string, string>;
}
