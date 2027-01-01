import type { HandedConfig } from '../../../foundation/lib/config/handed-config.types.ts';
import type { REPORTING_COMMANDS } from './reporting-commands.pure.ts';

export type ReportingCommand = (typeof REPORTING_COMMANDS)[number];

export type Command = ReportingCommand | 'index' | 'help';

export interface ModuleCommands {
  readonly key: string;
  readonly commands: readonly ReportingCommand[];
}

export interface Invocation {
  command: Command;
  modules: readonly string[];
  path: string;
  batch?: true;
  intents?: true;
  paths?: readonly string[];

  now: string;
  root: string;
  config: string;
  handed?: HandedConfig | undefined;
}

export type ParsedArgv =
  | { readonly kind: 'parsed'; readonly invocation: Invocation }
  | { readonly kind: 'refused'; readonly reason: string };
