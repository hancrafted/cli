import type { ConfigFaultCode, KeyFault } from '../../../response-contract/lib/config-fault.types.ts';

export type FrontmatterFaultCode =
  | ConfigFaultCode
  | 'CONFIG_MISSING_PATTERN_INTENT'
  | 'CONFIG_FRONTMATTER_FORBIDDEN_WITH_PAYLOAD'
  | 'CONFIG_ASSESS_WITHOUT_REQUIRED_FIELD';

export type FrontmatterFault = KeyFault<FrontmatterFaultCode>;
