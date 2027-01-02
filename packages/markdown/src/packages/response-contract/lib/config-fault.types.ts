import type { ConfigFault as SectionFault } from '@hancrafted/kernel';

export type ConfigFaultCode =
  | 'CONFIG_NOT_FOUND'
  | 'CONFIG_UNREADABLE'
  | 'CONFIG_NOT_YAML'
  | 'CONFIG_NO_MODULE_SECTION'
  | 'CONFIG_UNRECOGNISED_KEY'
  | 'CONFIG_INVALID_VALUE'
  | 'CONFIG_EMPTY_RULE_LIST'
  | 'CONFIG_DUPLICATE_RULE_ID'
  | 'CONFIG_SELECTOR_MISSING'
  | 'CONFIG_MISSING_RULE_INTENT'
  | 'CONFIG_EMPTY_INTENT'
  | 'CONFIG_EMPTY_CONSTRAINT';

export interface ConfigFault<TCode extends string = ConfigFaultCode> {
  code: TCode;
  location: string;
}

export interface KeyFault<TCode extends string = ConfigFaultCode> extends SectionFault {
  readonly code: TCode;
}
