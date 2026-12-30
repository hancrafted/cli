import type { AbsolutePath, ExitCode } from '@hancrafted/kernel';

export interface LockedWork<Planned> {
  readonly usage: string;
  readonly stored: AbsolutePath | undefined;
  readonly starts: boolean;
  readonly plan: () => Promise<Planned>;
  readonly work: (plan: Planned) => Promise<ExitCode>;
}
