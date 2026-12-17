import type { Facts, Finding } from '../detect/facts.types.ts';
import type { Action, JsonObject, Label } from '../plan/plan.types.ts';
import type { Policy } from '../update/part.types.ts';

export interface Ownership {
  kind: 'file' | 'block' | 'json' | 'line' | 'link';
  policy: Policy;
}

export interface RenderedFile {
  path: string;
  owner: Ownership;
  marker?: 'html' | 'hash';
  block?: string;
  target?: string;
  command?: string;
  patch?: JsonObject;
}

export interface RenderReport {
  harnessVersion: string;
  packs: string[];
  facts: Omit<Facts, 'existing' | 'packSource'>;
  existing: Finding[];
  files: RenderedFile[];
  scripts: Record<string, string>;
  devDependencies: string[];
  commands: string[];
  retiredAdrs: string[];
  labels: Label[];
  notices: string[];
}

export interface ReportInput {
  harnessVersion: string;
  packs: string[];
  facts: Facts;
  actions: Action[];
  retiredAdrs: string[];
}
