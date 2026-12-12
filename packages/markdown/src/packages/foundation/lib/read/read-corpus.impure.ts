import type { CorpusDocument, CorpusRead, ParsedDocument } from '../document/document.types.ts';
import { parseDocument } from '../document/parse-document.pure.ts';
import { hostPathOf } from '../platform/node-host.impure.ts';
import type { FileRead } from './file-read.types.ts';
import { rememberedRead } from './read-memo.impure.ts';

const parsed = new WeakMap<FileRead, ParsedDocument>();

function parsedOnce(found: FileRead & { kind: 'text' }): ParsedDocument {
  const remembered = parsed.get(found);
  if (remembered !== undefined) return remembered;

  const document = parseDocument(found.text);
  parsed.set(found, document);
  return document;
}

export function readCorpus(root: string, paths: readonly string[]): CorpusRead {
  const documents: CorpusDocument[] = [];
  for (const path of paths) {
    const found = rememberedRead(hostPathOf(root, [path]));
    if (found.kind !== 'text') return { kind: 'unreadable', path: found.location };
    documents.push({ path, ...parsedOnce(found) });
  }
  return { kind: 'read', documents };
}
