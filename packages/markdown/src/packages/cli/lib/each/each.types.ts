import type { ExitCode } from '@hancrafted/kernel';

export interface EachRun {
  readonly root: string;
  readonly config: string;
  readonly code: ExitCode;
  readonly stdout: string;
  readonly stderr: string;
}

export interface EachTermination {
  readonly stdout: string;
  readonly stderr: string;
  readonly code: ExitCode;
}

export interface EachAnswer {
  readonly present: boolean;
  readonly runs: readonly EachRun[];
  readonly ungoverned: readonly string[];
}

export interface EachFolders {
  readonly governed: readonly string[];
  readonly ungoverned: readonly string[];
}

export type EachArgv =
  | { readonly kind: 'whole' }
  | { readonly kind: 'each'; readonly folder: string; readonly rest: readonly string[] }
  | { readonly kind: 'refused'; readonly reason: string };
