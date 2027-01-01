import { join } from 'node:path';

import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { errorText } from '../lib/error-text.pure.ts';
import { InvalidCall } from '../lib/invalid-call.pure.ts';
import { parseVerifyConfig } from '../plan/config.pure.ts';
import type { VerifyConfig } from '../plan/plan.types.ts';
import { detectBaseBranch, runGit } from './git-facts.impure.ts';

const CONFIG_FILE = 'harness.config.json';

export async function readConfig(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  cwd: AbsolutePath,
): Promise<VerifyConfig> {
  const file = ports.fs.read(join(cwd, CONFIG_FILE) as AbsolutePath);
  if (file.kind === 'failed')
    throw new InvalidCall(`${CONFIG_FILE}: cannot be read (${file.code}); repair it and run again`);
  return configFrom(file.kind === 'text' ? file.text : undefined, await detectBaseBranch(ports, cwd));
}

export async function configAt(
  ports: Pick<Ports, 'proc' | 'machine'>,
  cwd: AbsolutePath,
  treeish: string,
): Promise<VerifyConfig> {
  const shown = await runGit(ports, cwd, ['show', `${treeish}:./${CONFIG_FILE}`]);
  return configFrom(shown.status === 0 ? shown.stdout : undefined, await detectBaseBranch(ports, cwd));
}

function parsedJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new InvalidCall(`${CONFIG_FILE}: not valid JSON (${errorText(error)})`);
  }
}

function configFrom(text: string | undefined, baseBranch: string): VerifyConfig {
  return parseVerifyConfig(text === undefined ? {} : parsedJson(text), baseBranch);
}
