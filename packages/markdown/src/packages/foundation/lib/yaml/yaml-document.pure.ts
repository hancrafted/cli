import { parse } from 'yaml';

import type { EmptyDocumentPolicy, YamlDocumentResult } from './yaml-document.types.ts';
import { isMapping } from './yaml-mapping.pure.ts';

const FAULT: YamlDocumentResult = { kind: 'fault' };

export function parseYamlDocument(text: string, emptyDocument: EmptyDocumentPolicy): YamlDocumentResult {
  let parsed: unknown;
  try {
    parsed = parse(text);
  } catch {
    return FAULT;
  }

  if (parsed === null || parsed === undefined) {
    return emptyDocument === 'empty-mapping' ? { kind: 'mapping', document: {} } : FAULT;
  }

  return isMapping(parsed) ? { kind: 'mapping', document: parsed } : FAULT;
}
