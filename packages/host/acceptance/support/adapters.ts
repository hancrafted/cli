import { spawnSync } from 'node:child_process';
import { chmodSync, statSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { nodePorts, treeAssets } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { temporaryFolder, writeFiles } from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

export interface World {
  readonly ports: Ports;
  readonly root: AbsolutePath;
  readonly finishedProcess: number;
  readonly at: (name: string) => AbsolutePath;
  readonly mayExecute: (name: string) => boolean;
}

export const LOCAL_TOOL = 'node_modules/.bin/sh';

const FILES = { 'note.txt': 'hello', 'folder/inner.txt': 'inner', [LOCAL_TOOL]: '#!/bin/sh\n' };
const LINK = { path: 'link.txt', target: 'note.txt' };
const OWNER_MAY_EXECUTE = 0o100;

const below =
  (root: string) =>
  (name: string): AbsolutePath =>
    join(root, name) as AbsolutePath;

export function scriptedAnswer(script: string, environment: Record<string, string> = {}) {
  return { command: '/bin/sh', args: ['-c', script], environment, output: 'capture' } as const;
}

export const EXITS_WITH_THREE = 'printf out; printf err >&2; exit 3';

function realWorld(): World {
  const root = temporaryFolder() as AbsolutePath;
  const at = below(root);
  writeFiles(root, FILES);
  chmodSync(at(LOCAL_TOOL), 0o755);
  symlinkSync(LINK.target, at(LINK.path));
  return {
    ports: nodePorts(treeAssets(root)),
    root,
    finishedProcess: spawnSync('/bin/sh', ['-c', 'exit 0']).pid,
    at,
    mayExecute: (name) => (statSync(at(name)).mode & OWNER_MAY_EXECUTE) !== 0,
  };
}

function memoryWorld(): World {
  const root = '/project' as AbsolutePath;
  const at = below(root);
  const ports = memoryPorts({
    files: Object.fromEntries(Object.entries(FILES).map(([name, text]) => [at(name), text])),
    symlinks: { [at(LINK.path)]: LINK.target },
    tools: { ls: '/bin/ls', sh: '/bin/sh' },
    respond: ({ args }) =>
      args.includes(EXITS_WITH_THREE)
        ? { code: 3, stdout: 'out', stderr: 'err', milliseconds: 0 }
        : { code: 0, stdout: '', stderr: '', milliseconds: 0 },
  });
  return {
    ports,
    root,
    finishedProcess: 424_242,
    at,
    mayExecute: (name) => ((ports.modeOf(at(name)) ?? 0) & OWNER_MAY_EXECUTE) !== 0,
  };
}

export const ADAPTERS: readonly (readonly [string, () => World])[] = [
  ['real', realWorld],
  ['memory', memoryWorld],
];
