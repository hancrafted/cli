import { bodyStructureModule } from '../body-structure-harness/module.ts';
import { frontmatterModule } from '../frontmatter-harness/module.ts';
import { indexesModule } from '../indexes-harness/module.ts';
import type { PinnedModule } from './lib/run/module-answers.types.ts';

export const MODULE_SET = [frontmatterModule, bodyStructureModule] as const satisfies readonly PinnedModule[];

export const CONFIG_MODULES = [...MODULE_SET, indexesModule] as const;
