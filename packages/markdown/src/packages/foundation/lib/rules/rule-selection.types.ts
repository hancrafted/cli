import type { SelectorRef } from '../../../response-contract/index.ts';
import type { Selector } from '../../../response-contract/lib/config-selector.types.ts';

// spec: packages/markdown/docs/decision-records/0007-selector-is-two-literal-axes.md#a-selector-is-two-literal-axes--folders-and-file-names--and-carries-no-glob
export type RuleHead = Selector & {
  ruleId: string;
  intent: string;
  excludeFiles?: readonly Selector[];
};

export type Selection = 'selected' | 'excluded' | 'unselected';

export interface TallyReading<R, F> {
  selection: (rule: R, file: F) => Selection;
  refOf: (rule: R) => SelectorRef;
}
