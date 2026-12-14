import type { InterruptSignal } from '@hancrafted/kernel';

export interface Stopping {
  readonly signal: InterruptSignal | undefined;
  readonly command: 'init' | 'update';
}
