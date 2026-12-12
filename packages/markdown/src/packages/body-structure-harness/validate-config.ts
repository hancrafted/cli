import type { SectionValidation } from '../response-contract/lib/config-module.types.ts';
import type { BodyStructureFaultCode } from './lib/validate/fault.types.ts';
import { isBodyStructureConfig, sectionFaults } from './lib/validate/section-faults.pure.ts';
import type { BodyStructureConfig } from './section.ts';

export function validateBodyStructureSection(
  section: unknown,
): SectionValidation<BodyStructureConfig, BodyStructureFaultCode> {
  if (isBodyStructureConfig(section)) return { section, faults: [] };
  return { faults: sectionFaults(section) };
}
