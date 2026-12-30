import type { Socket } from 'node:net';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';

export type AgentSystemService = 'com.apple.SecurityServer';

export interface AccessDescription {
  readonly hosts: readonly string[];
  readonly signInHosts: readonly string[];
  readonly systemServices?: readonly AgentSystemService[];
}

export interface ProfilePaths {
  readonly home: AbsolutePath;
  readonly root: AbsolutePath;
  readonly sources: readonly AbsolutePath[];
  readonly loopbackPorts: readonly number[];
  readonly systemServices: readonly AgentSystemService[];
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
  readonly inherits: (name: string) => boolean;
}

export type IsolationPorts = Pick<Ports, 'fs' | 'proc' | 'machine'> & { readonly dial?: Dial };

export interface IsolationRequest {
  readonly repository: AbsolutePath;
  readonly commit: string;
  readonly preparedCopy?: AbsolutePath;
  readonly access: AccessDescription;
  readonly loopbackPorts?: readonly number[];
}

export interface SourceRepository {
  readonly gitDirectory: AbsolutePath;
  readonly commit: string;
  readonly locations: readonly AbsolutePath[];
}

export interface CopyOrigin {
  readonly home: AbsolutePath;
  readonly source: SourceRepository;
  readonly searchPath: string;
}

export interface IsolatedCopy {
  readonly base: AbsolutePath;
  readonly root: AbsolutePath;
  readonly temporary: AbsolutePath;
  remove(): Promise<void>;
}

export interface CommandLine {
  readonly command: string;
  readonly args: readonly string[];
}

export interface IsolatedPlace {
  readonly root: AbsolutePath;
  readonly temporary: AbsolutePath;
  readonly environment: IsolatedEnvironment;
  wrap(command: string, args: readonly string[]): CommandLine;
  refusedConnections(): readonly string[];
  close(): Promise<void>;
}
