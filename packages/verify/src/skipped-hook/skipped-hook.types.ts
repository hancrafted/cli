export type SkippedHookName = 'pre-commit' | 'pre-push';

export interface SkippedHook {
  readonly hook: SkippedHookName;
  readonly tool: string;
  readonly command: string;
  readonly skippedAt: string;
  readonly head: string | undefined;
  readonly path: string;
}

export interface SkipMarkerShell {
  readonly locate: string;
  readonly onSkip: string;
  readonly onPass: string;
}
