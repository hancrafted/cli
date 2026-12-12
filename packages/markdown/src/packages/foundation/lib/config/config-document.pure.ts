import { parseYamlDocument } from '../yaml/yaml-document.pure.ts';
import type { ConfigParse } from './config-load.types.ts';

export function parseConfigDocument(text: string, location: string): ConfigParse {
  const result = parseYamlDocument(text, 'fault');
  if (result.kind === 'fault') {
    return { faults: [{ code: 'CONFIG_NOT_YAML', location }] };
  }
  return { document: result.document, faults: [] };
}
