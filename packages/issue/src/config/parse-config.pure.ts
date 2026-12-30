import { configShape } from './config-shape.pure.ts';
import { outcomeProblems } from './outcome-problems.pure.ts';
import type { ParsedConfig, TriageConfig } from './config.types.ts';
import { partProblems } from './part-problems.pure.ts';
import { referenceProblems } from './references.pure.ts';
import { renamedKeyProblems } from './renamed-keys.pure.ts';

export function parseConfig(document: unknown): ParsedConfig {
  const renamed = renamedKeyProblems(document);
  const problems =
    renamed.length > 0
      ? renamed
      : [
          ...configShape(document, ''),
          ...referenceProblems(document),
          ...partProblems(document),
          ...outcomeProblems(document),
        ];
  return problems.length === 0 ? { kind: 'parsed', config: document as TriageConfig } : { kind: 'refused', problems };
}
