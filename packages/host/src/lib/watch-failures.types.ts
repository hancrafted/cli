export interface FailureWatcher {
  readonly lostOutput: (error: unknown) => void;
  readonly uncaught: (error: unknown) => void;
}
