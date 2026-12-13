import type { Facts, Finding } from '../detect/facts.types.ts';
import type { Action, JsonObject } from '../plan/plan.types.ts';

export type Ownership = 'tool' | 'seeded' | 'block' | 'merged' | 'lines' | 'symlink' | 'script';

export interface RenderedFile {
  path: string;
  owner: Ownership;
  marker?: 'html' | 'hash';
  block?: string;
  target?: string;
  patch?: JsonObject;
}

export interface RenderReport {
  harnessVersion: string;
  packs: string[];
  facts: Omit<Facts, 'existing'>;
  existing: Finding[];
  files: RenderedFile[];
  scripts: Record<string, string>;
  devDependencies: string[];
  commands: string[];
  retiredAdrs: string[];
  labels: { name: string; color: string; description: string }[];
  notices: string[];
}

export interface ReportInput {
  harnessVersion: string;
  packs: string[];
  facts: Facts;
  actions: Action[];
  retiredAdrs: string[];
}
