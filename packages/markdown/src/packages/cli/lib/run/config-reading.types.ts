import type { ConfigFault } from '../../../response-contract/lib/config-fault.types.ts';
import type { LoadedConfig } from '../../../response-contract/lib/config-module.types.ts';

export type MarkdownSettings = LoadedConfig;

export interface MarkdownReading {
  readonly file: string;
  readonly settings?: MarkdownSettings | undefined;
  readonly faults: readonly ConfigFault<string>[];
  readonly lines: readonly string[];
}

export interface MarkdownConfigs {
  readonly ofCall?: MarkdownReading | undefined;
  readonly fileIn: (folder: string) => string | undefined;
  readonly read: (file: string) => Promise<MarkdownReading>;
  readonly readIn: (folder: string) => Promise<MarkdownReading | undefined>;
}
