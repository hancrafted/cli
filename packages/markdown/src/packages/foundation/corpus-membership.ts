import { isMarkdownFile } from './lib/tree/corpus-entry.pure.ts';
import { fileNameOf } from './lib/tree/selector-grammar.pure.ts';

// spec: packages/markdown/docs/decision-records/0007-selector-is-two-literal-axes.md#a-selector-is-two-literal-axes--folders-and-file-names--and-carries-no-glob
export function isCorpusPath(path: string): boolean {
  return isMarkdownFile(fileNameOf(path));
}
