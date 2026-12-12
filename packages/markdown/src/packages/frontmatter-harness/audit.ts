import { normalisePath } from '../foundation/lib/tree/path-shape.pure.ts';
import { selectionFor, selectorRefFor } from '../foundation/lib/rules/rule-selection.pure.ts';
import { tallyRules } from '../foundation/lib/rules/rule-tally.pure.ts';
import type { ModuleAudit } from '../response-contract/index.ts';
import type { FrontmatterConfig } from './section.ts';

export function auditRules(files: readonly string[], section: FrontmatterConfig | undefined): ModuleAudit {
  const normalised = files.map(normalisePath);
  return { rules: tallyRules(normalised, section?.rules ?? [], { selection: selectionFor, refOf: selectorRefFor }) };
}
