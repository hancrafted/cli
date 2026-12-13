export interface Basis extends Omit<PassStamp, 'steps'> {
  clean: boolean;
}

export interface PassRecord {
  before: Basis | undefined;
  steps: string[];
}

export interface PassStamp {
  commit: string;
  inputs: string;
  steps: string[];
}

export interface InputHash {
  name: string;
  hash: string;
}

export interface PushToCover {
  commit: string;
  inputs: string;
  steps: readonly string[];
}
