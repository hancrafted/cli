import type { ExitCode } from '@hancrafted/kernel';

export class UpdateStop extends Error {
  readonly code: ExitCode;

  constructor(code: ExitCode, message: string) {
    super(message);
    this.code = code;
  }
}
