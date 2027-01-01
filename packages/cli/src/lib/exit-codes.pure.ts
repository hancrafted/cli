import type { ExitCodes } from './exit-codes.types.ts';

export const DEFAULT_EXIT_CODES: ExitCodes = {
  succeeded: 0,
  helpShown: 0,
  answeredNo: 1,
  invalidCall: 2,
  environmentFailed: 3,
  interrupted: 130,
  terminated: 143,
};
