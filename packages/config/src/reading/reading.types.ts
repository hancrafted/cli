import type { FsRead } from '@hancrafted/kernel';

import type { ExitCodes } from '../section/exit-codes.types.ts';
import type { ProjectSettings } from '../section/project.types.ts';
import type { ConfigFault, ConfigSection } from '../section/section.types.ts';

export type AnySection = ConfigSection<string, unknown>;

export type SectionValues<Sections extends readonly AnySection[]> = {
  readonly [Section in Sections[number] as Section['name']]: Section extends ConfigSection<string, infer Value>
    ? Value
    : never;
};

export type ResolvedConfig<Sections extends readonly AnySection[]> = SectionValues<Sections> & {
  readonly hancraftedVersion: string | undefined;
  readonly project: ProjectSettings;
  readonly exitCodes: ExitCodes;
};

export type ReadAt = (path: string) => Promise<FsRead>;

export interface ConfigPlace {
  readonly folder: string;
  readonly named: string | undefined;
}

export interface RefusedConfig {
  readonly kind: 'refused';
  readonly file: string;
  readonly faults: readonly ConfigFault[];
  readonly lines: readonly string[];
}

export type ConfigReading<Value> =
  | { readonly kind: 'resolved'; readonly file: string | undefined; readonly value: Value }
  | RefusedConfig;

export interface ProjectConfigReader<Sections extends readonly AnySection[]> {
  read(place: ConfigPlace, readAt: ReadAt): Promise<ConfigReading<ResolvedConfig<Sections>>>;
}

export interface UserConfigFile {
  readonly path: string;
  readonly content: FsRead;
}

export interface UserConfigReading<Value> {
  readonly kind: 'missing' | 'read' | 'unreadable';
  readonly value: Value;
  readonly faults: readonly ConfigFault[];
  readonly lines: readonly string[];
}
