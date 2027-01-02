import type { MarkdownConfigs } from '../run/config-reading.types.ts';
import type { ExitCode } from '../run/exit-codes.types.ts';

export interface EachRun {
  readonly root: string;
  readonly config: string;
  readonly code: ExitCode;
  readonly stdout: string;
  readonly stderr: string;
}

export interface EachCall {
  readonly cwd: string;
  readonly configs: MarkdownConfigs;
}

export interface EachTermination {
  readonly stdout: string;
  readonly stderr: string;
  readonly code: ExitCode;
}

export interface EachAnswer {
  readonly runs: readonly EachRun[];
  readonly ungoverned: readonly string[];
}

export interface GovernedFolder {
  readonly root: string;
  readonly config: string;
}

export interface EachFolders {
  readonly governed: readonly GovernedFolder[];
  readonly ungoverned: readonly string[];
}

export type EachArgv =
  | { readonly kind: 'whole' }
  | { readonly kind: 'each'; readonly folder: string; readonly rest: readonly string[] }
  | { readonly kind: 'refused'; readonly reason: string };
