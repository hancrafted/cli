import type { SectionValidation } from '../response-contract/lib/config-module.types.ts';
import type { FrontmatterFaultCode } from './lib/validate/fault.types.ts';
import { sectionFaults } from './lib/validate/section-faults.pure.ts';
import { isFrontmatterConfig } from './lib/validate/section-narrowing.pure.ts';
import type { FrontmatterConfig } from './section.ts';

export function validateFrontmatterSection(
  section: unknown,
): SectionValidation<FrontmatterConfig, FrontmatterFaultCode> {
  if (isFrontmatterConfig(section)) return { section, faults: [] };
  return { faults: sectionFaults(section) };
}
