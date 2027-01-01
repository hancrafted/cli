import type { AbsolutePath } from './brand.types.ts';

export interface Io {
  out(text: string): void;
  err(text: string): void;
  readStdin(): Promise<string>;
}

export type CommandName = 'markdown' | 'init' | 'evals' | 'adr' | 'verify' | 'update' | 'slot';

export type Outcome =
  | 'succeeded'
  | 'helpShown'
  | 'answeredNo'
  | 'invalidCall'
  | 'environmentFailed'
  | 'interrupted'
  | 'terminated';

export interface NamedPlaces {
  readonly root?: string;
  readonly config?: string;
}

export interface CallPlace {
  readonly cwd: AbsolutePath;
  readonly root: AbsolutePath;
  readonly named: NamedPlaces;
}

export interface Command {
  readonly name: CommandName;
  readonly summary: string;
  run(argv: readonly string[], io: Io, place: CallPlace): Promise<Outcome>;
}
