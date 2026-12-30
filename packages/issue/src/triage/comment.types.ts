import type { MachineNames } from '@hancrafted/kernel';

export interface Longest {
  readonly reason: number;
  readonly quote: number;
  readonly output: number;
  readonly scripts: boolean;
}

export interface Shown extends Longest {
  readonly names: MachineNames;
}

export interface Comment {
  readonly text: string;
  readonly gap?: string;
}
