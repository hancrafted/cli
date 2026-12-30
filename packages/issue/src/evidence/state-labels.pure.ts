import type { TriageConfig } from '../config/config.types.ts';
import { triageMay } from '../triage/write-right.pure.ts';

export const settableStateLabels = (config: TriageConfig): readonly string[] =>
  Object.values(config.parts).flatMap((part) =>
    (part.transitions ?? []).flatMap((to) => {
      const label = config.states[to]?.label;
      return label !== undefined && triageMay(config, part, { kind: 'move', to }) === 'write' ? [label] : [];
    }),
  );
