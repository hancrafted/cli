import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { invoke, note } from './adopter-eval-process.ts';

const MIRROR_FOLDER = resolve(process.env.ADOPTER_EVAL_MIRROR ?? '.cache/adopter-eval-mirror');
const GITHUB = 'https://github.com/';
const CLONE_TIMEOUT_MILLISECONDS = 300_000;

export interface LockedSource {
  source: string;
  commit: string;
}

export function lockedSources(lockText: string): LockedSource[] {
  const lock: { skills: Record<string, { source: string; commit: string }> } = JSON.parse(lockText);
  const found = new Map<string, Set<string>>();
  for (const { source, commit } of Object.values(lock.skills)) {
    found.set(source, (found.get(source) ?? new Set()).add(commit));
  }
  return [...found].flatMap(([source, commits]) => [...commits].map((commit) => ({ source, commit })));
}

export const rewriteConfig = (mirror: string): string => `[url "${mirror}/"]\n\tinsteadOf = ${GITHUB}\n`;

const repositoryOf = (mirror: string, source: string): string => join(mirror, `${source}.git`);

async function holds(repository: string, commit: string): Promise<boolean> {
  if (!existsSync(repository)) return false;
  const ran = await invoke({ command: 'git', args: ['cat-file', '-e', `${commit}^{commit}`], cwd: repository });
  return ran.code === 0;
}

async function fetchInto(
  mirror: string,
  { source, commit }: LockedSource,
  fetch: boolean,
): Promise<string | undefined> {
  const repository = repositoryOf(mirror, source);
  if (await holds(repository, commit)) return undefined;
  if (!fetch) return `the mirror holds no ${source}@${commit}`;
  const args = existsSync(repository)
    ? ['remote', 'update', '--prune']
    : ['clone', '--mirror', '-q', `${GITHUB}${source}.git`, repository];
  mkdirSync(join(repository, '..'), { recursive: true });
  const ran = await invoke({ command: 'git', args, cwd: mirror, timeoutMilliseconds: CLONE_TIMEOUT_MILLISECONDS });
  if (ran.code !== 0) return note(`git ${args.slice(0, 2).join(' ')} ${GITHUB}${source}.git`, ran);
  return (await holds(repository, commit)) ? undefined : `${GITHUB}${source}.git has no commit ${commit}`;
}

export async function warmMirror(
  lockPath: string,
  { fetch = true }: { fetch?: boolean } = {},
): Promise<{ environment: Record<string, string>; report: string }> {
  mkdirSync(MIRROR_FOLDER, { recursive: true });
  const failures: string[] = [];
  for (const locked of lockedSources(readFileSync(lockPath, 'utf8'))) {
    const failure = await fetchInto(MIRROR_FOLDER, locked, fetch);
    if (failure !== undefined) failures.push(failure);
  }
  if (failures.length > 0)
    return {
      environment: {},
      report: `mirror could not be warmed, init clones from the network: ${failures.join('; ')}`,
    };
  const config = join(MIRROR_FOLDER, 'gitconfig');
  writeFileSync(config, rewriteConfig(MIRROR_FOLDER));
  return {
    environment: { GIT_CONFIG_GLOBAL: config },
    report: `skills clone routed to the local mirror ${MIRROR_FOLDER}`,
  };
}
