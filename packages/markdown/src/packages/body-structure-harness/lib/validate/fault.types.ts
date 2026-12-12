import type { ConfigFault, ConfigFaultCode } from '../../../response-contract/lib/config-fault.types.ts';

export type BodyStructureFaultCode =
  | ConfigFaultCode
  | 'CONFIG_ENTRY_KEY_NOT_FOR_PURPOSE'
  | 'CONFIG_ENUMERATION_WITHOUT_COUNT'
  | 'CONFIG_ENUMERATION_PINS_TEXT'
  | 'CONFIG_COUNT_BOUNDS_INVERTED'
  | 'CONFIG_ENTRY_BEYOND_MAX_LEVEL'
  | 'CONFIG_MAX_LEVEL_ON_CLOSED_SPINE'
  | 'CONFIG_DUPLICATE_VOCABULARY_TITLE'
  | 'CONFIG_DUPLICATE_BLOCK_KIND'
  | 'CONFIG_NESTED_ENTRY_NOT_DEEPER'
  | 'CONFIG_PATTERN_WITH_ALLOWED';

export type BodyStructureFault = ConfigFault<BodyStructureFaultCode>;
