import type { ConfigFault } from './config-fault.types.ts';

export interface SectionValidation<TSection, TFaultCode extends string = string> {
  section?: TSection;

  faults: readonly ConfigFault<TFaultCode>[];
}

export interface ModuleDescriptor<
  TSection = unknown,
  TQuery = unknown,
  TAudit = unknown,
  TAssess = unknown,
  TCheck = unknown,
  TFaultCode extends string = string,
> {
  key: string;

  validateSection(raw: unknown): SectionValidation<TSection, TFaultCode>;

  query?(path: string, config: LoadedConfig): TQuery;

  audit?(root: string, files: readonly string[], config: LoadedConfig): TAudit;

  assess?(file: { root: string; path: string }, now: string, config: LoadedConfig): TAssess;

  check?(root: string, files: readonly string[], config: LoadedConfig): TCheck;
}

export interface LoadedConfig {
  sectionFor<TSection>(module: ModuleDescriptor<TSection>): TSection | undefined;
}
