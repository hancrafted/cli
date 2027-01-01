import { EXIT_CODES_SECTION } from '../section/exit-codes.pure.ts';
import { PROJECT_SECTION } from '../section/project.pure.ts';
import type { ConfigSection } from '../section/section.types.ts';

const VERSION_SECTION: ConfigSection<'hancraftedVersion', string | undefined> = {
  name: 'hancraftedVersion',
  defaults: undefined,
  check: (version, shape) => (version === undefined ? { value: undefined, faults: [] } : shape.text(version, [])),
};

export const OWN_SECTIONS = [VERSION_SECTION, PROJECT_SECTION, EXIT_CODES_SECTION] as const;
