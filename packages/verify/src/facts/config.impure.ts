import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { parseVerifyConfig } from '../plan/config.pure.ts';
import type { VerifyConfig } from '../plan/plan.types.ts';
import { detectBaseBranch, runGit } from './git-facts.impure.ts';

const CONFIG_FILE = 'harness.config.json';

export async function readConfig(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  cwd: AbsolutePath,
): Promise<VerifyConfig> {
  const file = ports.fs.read(join(cwd, CONFIG_FILE) as AbsolutePath);
  return configFrom(file.kind === 'text' ? file.text : undefined, await detectBaseBranch(ports, cwd));
}

export async function configAt(
  ports: Pick<Ports, 'proc' | 'machine'>,
  cwd: AbsolutePath,
  treeish: string,
): Promise<VerifyConfig> {
  const shown = await runGit(ports, cwd, ['show', `${treeish}:${CONFIG_FILE}`]);
  return configFrom(shown.status === 0 ? shown.stdout : undefined, await detectBaseBranch(ports, cwd));
}

function configFrom(text: string | undefined, baseBranch: string): VerifyConfig {
  let raw: unknown = {};
  try {
    if (text !== undefined) raw = JSON.parse(text);
  } catch {
    raw = {};
  }
  return parseVerifyConfig(raw, baseBranch);
}
