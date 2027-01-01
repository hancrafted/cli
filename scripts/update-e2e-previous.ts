import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { invoke, note, type Result } from './adopter-eval-process.ts';

const ARCHIVE = 'git archive "$1" | tar -x -C "$2"';
const ENTRY = 'packages/cli/src/main.ts';
const INSTALL_TIMEOUT_MILLISECONDS = 600_000;

export type Network = 'offline' | 'warm';

export function npmEnvironment(network: Network): Record<string, string> {
  const mode: Record<string, string> =
    network === 'offline' ? { npm_config_offline: 'true' } : { npm_config_prefer_offline: 'true' };
  return { ...mode, npm_config_loglevel: 'notice' };
}

const UNANSWERED = /request to \S+(?= failed: cache mode is 'only-if-cached')/;
const NOT_CACHED = /npm error code ENOTCACHED/;

export function coldCacheCause(output: string): string | undefined {
  return UNANSWERED.exec(output)?.[0] ?? NOT_CACHED.exec(output)?.[0];
}

export class ColdCache extends Error {
  readonly uncached: string;

  constructor(uncached: string, message: string) {
    super(message);
    this.uncached = uncached;
  }
}

export function failure(label: string, ran: Result): Error {
  const message = note(label, ran);
  const cause = coldCacheCause(`${ran.stderr}${ran.stdout}`);
  return cause === undefined ? new Error(message) : new ColdCache(cause, message);
}

export function retryAfter(error: unknown, network: Network): Network | undefined {
  return error instanceof ColdCache && network === 'offline' ? 'warm' : undefined;
}

export const WARM_STEP = 'npm run smoke:update -- --warm';

const RELEASE_TAGS = ['tag', '--list', 'v*', '--no-contains', 'HEAD', '--sort=-version:refname'];

export async function newestRelease(repository: string): Promise<string> {
  const listed = await invoke({ command: 'git', args: RELEASE_TAGS, cwd: repository });
  if (listed.code !== 0) throw new Error(note(`git ${RELEASE_TAGS.join(' ')}`, listed));
  const [newest] = listed.stdout.split('\n');
  if (newest === '')
    throw new Error('no release tag v* before this commit, so there is no release to update from: git fetch --tags');
  return newest;
}

export async function buildPrevious(parent: string, release: string, network: Network): Promise<string> {
  const previous = join(parent, `previous-${release}`);
  mkdirSync(previous);
  const archived = await invoke({ command: 'sh', args: ['-c', ARCHIVE, 'sh', release, previous], cwd: resolve('.') });
  if (archived.code !== 0) throw new Error(note(`git archive ${release}`, archived));
  const installed = await invoke({
    command: 'npm',
    args: ['ci', '--ignore-scripts', '--no-audit', '--no-fund'],
    cwd: previous,
    environment: npmEnvironment(network),
    timeoutMilliseconds: INSTALL_TIMEOUT_MILLISECONDS,
  });
  if (installed.code !== 0) throw failure(`npm ci from the lockfile of ${release}`, installed);
  const binary = join(parent, `hancrafted-${release}`);
  const built = await invoke({
    command: 'bun',
    args: ['build', '--compile', ENTRY, '--outfile', binary],
    cwd: previous,
    timeoutMilliseconds: 300_000,
  });
  if (built.code !== 0) throw new Error(note(`bun build at ${release}`, built));
  return binary;
}
