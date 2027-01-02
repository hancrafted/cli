import { selectorRefFor as coreSelectorRefFor } from '../../../foundation/lib/rules/rule-selection.pure.ts';
import { tallyRules as coreTallyRules } from '../../../foundation/lib/rules/rule-tally.pure.ts';
import type { RuleAudit, SelectorRef } from '../../../response-contract/index.ts';
import type { BodyStructureRule } from '../../section.ts';
import { bodySelectionFor } from '../rules/body-rules.pure.ts';

interface TypedFile {
  path: string;
  type: string | undefined;
}

function selectorRefFor(rule: BodyStructureRule): SelectorRef {
  return {
    ...coreSelectorRefFor(rule),
    ...(rule.documentTypes === undefined ? {} : { documentTypes: rule.documentTypes }),
  };
}

export function tallyBodyRules(files: readonly TypedFile[], rules: readonly BodyStructureRule[]): readonly RuleAudit[] {
  return coreTallyRules(files, rules, {
    selection: (rule, file) => bodySelectionFor(rule, file.path, file.type),
    refOf: selectorRefFor,
  });
}
