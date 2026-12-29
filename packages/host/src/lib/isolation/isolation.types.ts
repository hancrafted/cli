import type { Socket } from 'node:net';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';

export type IsolatedAgentName = 'claude' | 'copilot' | 'codex' | 'antigravity';

export interface AccessDescription {
  readonly state: readonly string[];
  readonly frozen: readonly string[];
  readonly hidden: readonly string[];
  readonly hosts: readonly string[];
  readonly signInHosts: readonly string[];
  readonly listens?: boolean;
}

export interface ProfilePaths {
  readonly home: AbsolutePath;
  readonly root: AbsolutePath;
  readonly sources: readonly AbsolutePath[];
  readonly loopbackPorts: readonly number[];
}

export type ConnectionVerdict =
  | { readonly kind: 'refused' }
  | { readonly kind: 'model' | 'sign-in'; readonly host: string };

export type Dial = (host: string, port: number) => Socket;

export interface ModelProxy {
  readonly port: number;
  refusedConnections(): readonly string[];
  close(): Promise<void>;
}

export interface IsolatedEnvironment {
  readonly additions: Readonly<Record<string, string>>;
  readonly omits: (name: string) => boolean;
}

export type IsolationPorts = Pick<Ports, 'fs' | 'proc' | 'machine'> & { readonly dial?: Dial };

export interface IsolationRequest {
  readonly repository: AbsolutePath;
  readonly commit: string;
  readonly access: AccessDescription;
  readonly loopbackPorts?: readonly number[];
}

export interface SourceRepository {
  readonly gitDirectory: AbsolutePath;
  readonly commit: string;
  readonly locations: readonly AbsolutePath[];
}

export interface IsolatedPlace {
  readonly root: AbsolutePath;
  readonly environment: IsolatedEnvironment;
  wrap(command: string, args: readonly string[]): { command: string; args: readonly string[] };
  refusedConnections(): readonly string[];
  close(): Promise<void>;
}
