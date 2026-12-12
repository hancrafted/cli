import { normalisePath } from '../foundation/lib/tree/path-shape.pure.ts';
import { readCorpus } from '../foundation/read-corpus.ts';
import type { CorpusAudit } from './lib/audit/corpus-audit.types.ts';
import { tallyBodyRules } from './lib/audit/rule-tally.pure.ts';
import { documentTypeOf } from './lib/document/document-type.pure.ts';
import { pathsToAudit } from './lib/rules/body-rules.pure.ts';
import type { BodyStructureConfig } from './section.ts';

export type { CorpusAudit } from './lib/audit/corpus-audit.types.ts';

export function auditRules(
  root: string,
  files: readonly string[],
  section: BodyStructureConfig | undefined,
): CorpusAudit {
  const rules = section?.rules ?? [];
  const paths = files.map(normalisePath);
  const read = readCorpus(root, pathsToAudit(paths, rules));
  if (read.kind === 'unreadable') return read;

  const types = new Map(read.documents.map((document) => [document.path, documentTypeOf(document.frontmatter)]));
  return {
    rules: tallyBodyRules(
      paths.map((path) => ({ path, type: types.get(path) })),
      rules,
    ),
  };
}
