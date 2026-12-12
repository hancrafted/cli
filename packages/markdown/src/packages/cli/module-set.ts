import { bodyStructureModule } from '../body-structure-harness/module.ts';
import { frontmatterModule } from '../frontmatter-harness/module.ts';
import type { PinnedModule } from './lib/run/module-answers.types.ts';

export const MODULE_SET = [frontmatterModule, bodyStructureModule] as const satisfies readonly PinnedModule[];
