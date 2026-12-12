import { normalisePath } from '../foundation/lib/tree/path-shape.pure.ts';
import { readCorpus } from '../foundation/read-corpus.ts';
import { moduleCheckFor } from './lib/check/corpus-check.pure.ts';
import type { CorpusCheck } from './lib/check/corpus-check.types.ts';
import { pathsToOpen } from './lib/rules/body-rules.pure.ts';
import type { BodyStructureConfig } from './section.ts';

export type { CorpusCheck } from './lib/check/corpus-check.types.ts';

export function checkCorpus(
  root: string,
  files: readonly string[],
  section: BodyStructureConfig | undefined,
): CorpusCheck {
  const rules = section?.rules ?? [];
  const read = readCorpus(root, pathsToOpen(files.map(normalisePath), rules));
  if (read.kind === 'unreadable') return read;
  return { kind: 'checked', result: moduleCheckFor(read.documents, rules) };
}
