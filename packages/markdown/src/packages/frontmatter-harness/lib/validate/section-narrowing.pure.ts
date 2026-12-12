import type { FrontmatterConfig } from '../../section.ts';
import { sectionFaults } from './section-faults.pure.ts';

export function isFrontmatterConfig(section: unknown): section is FrontmatterConfig {
  return sectionFaults(section).length === 0;
}
