import { isMarkdownFile } from './lib/tree/corpus-entry.pure.ts';
import { fileNameOf } from './lib/tree/selector-grammar.pure.ts';

export function isCorpusPath(path: string): boolean {
  return isMarkdownFile(fileNameOf(path));
}
