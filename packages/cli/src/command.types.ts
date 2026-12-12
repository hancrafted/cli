export interface Termination {
  readonly stdout: string;
  readonly stderr: string;
  readonly code: number;
}

export interface Command {
  readonly name: string;
  readonly summary: string;
  readonly run: (argv: readonly string[]) => Termination | Promise<Termination>;
}
