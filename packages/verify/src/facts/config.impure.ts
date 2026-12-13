import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { parseVerifyConfig } from '../plan/config.pure.ts';
import type { VerifyConfig } from '../plan/plan.types.ts';
import { detectBaseBranch } from './git-facts.impure.ts';

export async function readConfig(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  cwd: AbsolutePath,
): Promise<VerifyConfig> {
  const file = ports.fs.read(join(cwd, 'harness.config.json') as AbsolutePath);
  let raw: unknown = {};
  try {
    if (file.kind === 'text') raw = JSON.parse(file.text);
  } catch {
    raw = {};
  }
  return parseVerifyConfig(raw, await detectBaseBranch(ports, cwd));
}
