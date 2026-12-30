import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { parse } from 'yaml';
import type { ParsedConfig } from './config.types.ts';
import { parseConfig } from './parse-config.pure.ts';
import { sinceInTheFuture } from './since-in-the-future.pure.ts';

const refused = (problem: string): ParsedConfig => ({ kind: 'refused', problems: [problem] });

export function loadConfig({ fs, clock }: Pick<Ports, 'fs' | 'clock'>, file: AbsolutePath): ParsedConfig {
  const read = fs.read(file);
  if (read.kind === 'missing') return refused(`there is no file ${file}`);
  if (read.kind === 'failed') return refused(`cannot read ${file}: ${read.code}`);
  let document: unknown;
  try {
    document = parse(read.text, { stringKeys: true });
  } catch (error) {
    return refused(`${file} is not valid YAML: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = parseConfig(document);
  if (parsed.kind === 'refused') return parsed;
  const problems = sinceInTheFuture(parsed.config, new Date(clock.now()).toISOString());
  return problems.length === 0 ? parsed : { kind: 'refused', problems };
}
