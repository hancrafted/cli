import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { invoke, note } from './adopter-eval-process.ts';

export const BEFORE_THE_MANIFEST = '6ee864a6ba4b49221257de48490be0125d74b876';

export const FIRST_MANIFEST = '6eaf91be30a3f059959ee0ec12a6713742547f39';

const ARCHIVE = 'git archive "$1" | tar -x -C "$2"';
const ENTRY = 'packages/cli/src/main.ts';
const INSTALL_TIMEOUT_MILLISECONDS = 600_000;

export type Network = 'offline' | 'warm';

export function npmEnvironment(network: Network): Record<string, string> {
  return network === 'offline' ? { npm_config_offline: 'true' } : { npm_config_prefer_offline: 'true' };
}

export const WARM_STEP = 'npm run smoke:update -- --warm';

export async function buildPrevious(parent: string, commit: string, network: Network): Promise<string> {
  const previous = join(parent, `previous-${commit.slice(0, 8)}`);
  mkdirSync(previous);
  const archived = await invoke({ command: 'sh', args: ['-c', ARCHIVE, 'sh', commit, previous], cwd: resolve('.') });
  if (archived.code !== 0)
    throw new Error(note(`git archive ${commit} (a shallow clone lacks it: git fetch --unshallow)`, archived));
  const installed = await invoke({
    command: 'npm',
    args: ['ci', '--ignore-scripts', '--no-audit', '--no-fund'],
    cwd: previous,
    environment: npmEnvironment(network),
    timeoutMilliseconds: INSTALL_TIMEOUT_MILLISECONDS,
  });
  if (installed.code !== 0)
    throw new Error(note(`npm ci from the lockfile of ${commit} (a cold npm cache needs ${WARM_STEP})`, installed));
  const binary = join(parent, `hancrafted-${commit.slice(0, 8)}`);
  const built = await invoke({
    command: 'bun',
    args: ['build', '--compile', ENTRY, '--outfile', binary],
    cwd: previous,
    timeoutMilliseconds: 300_000,
  });
  if (built.code !== 0) throw new Error(note(`bun build at ${commit}`, built));
  return binary;
}
