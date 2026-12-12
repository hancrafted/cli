import type { Selector } from '../../../response-contract/lib/config-selector.types.ts';
import type { SelectorRef } from '../../../response-contract/index.ts';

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
