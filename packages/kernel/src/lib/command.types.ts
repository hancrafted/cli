import type { AbsolutePath, ExitCode } from './brand.types.ts';

export interface Io {
  out(text: string): void;
  err(text: string): void;
  readStdin(): Promise<string>;
}

export type CommandName = 'markdown' | 'init' | 'evals' | 'adr' | 'verify' | 'update' | 'slot';

export interface Command {
  readonly name: CommandName;
  readonly summary: string;
  run(argv: readonly string[], io: Io, cwd: AbsolutePath): Promise<ExitCode>;
}
