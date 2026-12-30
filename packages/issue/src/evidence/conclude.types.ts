import type { Conclusion } from '../config/config.types.ts';

export type CheckResult = 'solved' | 'not solved' | 'unusable' | 'none';

export type GoneResult = 'gone' | 'still there' | 'unusable' | 'none';

export interface Facts {
  readonly check: CheckResult;
  readonly gone: GoneResult;
  readonly bug: boolean;
  readonly wanted: boolean;
  readonly contradiction: boolean;
  readonly easyToRevert: boolean;
  readonly security: boolean;
}

export type Unmet =
  | 'there is no check'
  | 'the check is not usable'
  | 'the script that looks whether the thing is gone is not usable'
  | 'the ticket is not a bug'
  | 'no document and no line of the ticket says the wanted behaviour'
  | 'the wanted behaviour contradicts a decision'
  | 'the change is not easy to revert'
  | 'the ticket or the proposal says security';

export interface Concluded {
  readonly conclusion: Conclusion;
  readonly unmet: readonly Unmet[];
}
