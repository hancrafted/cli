import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { parse } from 'yaml';
import type { ParsedConfig } from './config.types.ts';
import { parseConfig } from './parse-config.pure.ts';

const refused = (problem: string): ParsedConfig => ({ kind: 'refused', problems: [problem] });

export function loadConfig(fs: Fs, file: AbsolutePath): ParsedConfig {
  const read = fs.read(file);
  if (read.kind === 'missing') return refused(`there is no file ${file}`);
  if (read.kind === 'failed') return refused(`cannot read ${file}: ${read.code}`);
  let document: unknown;
  try {
    document = parse(read.text, { stringKeys: true });
  } catch (error) {
    return refused(`${file} is not valid YAML: ${error instanceof Error ? error.message : String(error)}`);
  }
  return parseConfig(document);
}
