import { normalisePath } from '../foundation/lib/tree/path-shape.pure.ts';
import { readCorpus } from '../foundation/read-corpus.ts';
import { moduleCheckFor } from './lib/check/check-result.pure.ts';
import type { CorpusCheck } from './lib/check/check.types.ts';
import { governedFiles } from './lib/check/corpus-governance.pure.ts';
import type { FrontmatterConfig } from './section.ts';

export type { CorpusCheck } from './lib/check/check.types.ts';

export function checkCorpus(
  root: string,
  files: readonly string[],
  section: FrontmatterConfig | undefined,
): CorpusCheck {
  const governed = governedFiles(files.map(normalisePath), section?.rules ?? []);

  const read = readCorpus(
    root,
    governed.map((file) => file.path),
  );
  if (read.kind === 'unreadable') return read;

  const sources = read.documents.map((document, index) => ({
    path: document.path,
    rule: governed[index].rule,
    frontmatter: document.frontmatter,
  }));
  return { kind: 'checked', result: moduleCheckFor(sources) };
}
