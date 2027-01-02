import type { ConfigKey, ConfigSection, FsRead } from '@hancrafted/kernel';

import type { ConfigValues } from '../document/config-document.types.ts';
import type { ExitCodes } from '../section/exit-codes.types.ts';
import type { ProjectSettings } from '../section/project.types.ts';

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

export interface KeyPlace {
  readonly file: string;
  readonly line: number;
  readonly key: ConfigKey;
}

export interface ConfigLayer {
  readonly values: ConfigValues;
  readonly placeOf: (key: ConfigKey) => KeyPlace;
}

export interface OlderSections {
  readonly file: string;
  readonly values: ConfigValues;
}

export interface PlacedFault extends KeyPlace {
  readonly code: string;
  readonly wayOut: string;
}

export interface FaultReport {
  readonly faults: readonly PlacedFault[];
  readonly lines: readonly string[];
}

export interface RefusedConfig extends FaultReport {
  readonly kind: 'refused';
}

export type ConfigReading<Value> =
  | {
      readonly kind: 'resolved';
      readonly file: string | undefined;
      readonly value: Value;
      readonly written: ConfigValues;
    }
  | RefusedConfig;

export interface ProjectConfigReader<Sections extends readonly AnySection[]> {
  read(
    named: string | undefined,
    readAt: ReadAt,
    older?: OlderSections,
  ): Promise<ConfigReading<ResolvedConfig<Sections>>>;
}

export interface UserConfigFile {
  readonly path: string;
  readonly content: FsRead;
}

export interface UserConfigReading<Value> extends FaultReport {
  readonly kind: 'missing' | 'read' | 'unreadable';
  readonly value: Value;
}
