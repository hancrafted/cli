import type { AbsolutePath, Ports, PreparedCommit } from '@hancrafted/kernel';
import type { CheckWorkshopSettings } from '../check-workshop/check-workshop.types.ts';

export type ChangePorts = (ports: Ports) => Ports;

export interface CheckWorld {
  readonly root: string;
  readonly home: string;
  readonly repository: AbsolutePath;
  readonly other: string;
  readonly keychain: string;
  readonly longFile: string;
  readonly folders: readonly AbsolutePath[];
  prepare(commands?: readonly string[], settings?: CheckWorkshopSettings): Promise<PreparedCommit>;
  program(name: string, text: string): string;
  closePrepared(): Promise<void>;
  close(): Promise<void>;
}
