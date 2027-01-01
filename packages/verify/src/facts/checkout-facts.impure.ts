import { basename, dirname, isAbsolute, join } from 'node:path';

import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { isRecord } from '../lib/json.pure.ts';
import type { CheckoutFacts } from '../plan/preflight.types.ts';
import { gitCommonDir, runGit } from './git-facts.impure.ts';
import { installIsStale } from './install-drift.pure.ts';
import { readPackageJson } from './package-json.impure.ts';

type CheckoutPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

async function gitConfig(ports: CheckoutPorts, root: AbsolutePath, key: string): Promise<string> {
  const run = await runGit(ports, root, ['config', '--get', key]);
  return run.status === 0 ? run.stdout : '';
}

function textAt(ports: CheckoutPorts, file: AbsolutePath): string | undefined {
  const read = ports.fs.read(file);
  return read.kind === 'text' ? read.text : undefined;
}

function nodeModulesKind(ports: CheckoutPorts, root: AbsolutePath): CheckoutFacts['nodeModules'] {
  const nodeModules = join(root, 'node_modules') as AbsolutePath;
  const kind = ports.fs.kindOf(nodeModules, false);
  if (kind === undefined) return 'missing';
  if (kind === 'symlink') return 'symlink';
  const lock = textAt(ports, join(root, 'package-lock.json') as AbsolutePath);
  const installed = textAt(ports, join(nodeModules, '.package-lock.json') as AbsolutePath);
  return installIsStale(lock, installed) ? 'stale' : 'directory';
}

function declaresHusky(ports: CheckoutPorts, root: AbsolutePath): boolean {
  if (ports.fs.kindOf(join(root, '.husky') as AbsolutePath, true) !== undefined) return true;
  const { devDependencies } = readPackageJson(ports, root);
  return isRecord(devDependencies) && devDependencies.husky !== undefined;
}

const HUSKY_GENERATED = '_';

function hookSource(hooks: AbsolutePath, name: string): AbsolutePath {
  const folder = basename(hooks) === HUSKY_GENERATED ? dirname(hooks) : hooks;
  return join(folder, name) as AbsolutePath;
}

async function hooksFolder(ports: CheckoutPorts, checkout: AbsolutePath): Promise<AbsolutePath | undefined> {
  const hooksPath = await gitConfig(ports, checkout, 'core.hooksPath');
  if (hooksPath === '') return undefined;
  const top = (await runGit(ports, checkout, ['rev-parse', '--show-toplevel'])).stdout;
  const hooks = (isAbsolute(hooksPath) ? hooksPath : join(top === '' ? checkout : top, hooksPath)) as AbsolutePath;
  return ports.fs.kindOf(hooks, true) === undefined ? undefined : hooks;
}

async function hookFacts(
  ports: CheckoutPorts,
  root: AbsolutePath,
  required: readonly string[],
): Promise<Pick<CheckoutFacts, 'hooksNotInstalled' | 'missingHooks'>> {
  if (required.length === 0 && !declaresHusky(ports, root)) return { hooksNotInstalled: false, missingHooks: [] };
  const hooks = await hooksFolder(ports, root);
  if (hooks === undefined) return { hooksNotInstalled: true, missingHooks: [] };
  const missingHooks = required.filter((name) => ports.fs.kindOf(hookSource(hooks, name), true) !== 'file');
  return { hooksNotInstalled: false, missingHooks };
}

function claudeRulesNotLinks(ports: CheckoutPorts, root: AbsolutePath): string[] {
  const entries = ports.fs.list(join(root, '.claude', 'rules') as AbsolutePath) ?? [];
  return entries
    .filter((entry) => entry.kind !== 'symlink')
    .map((entry) => entry.name)
    .sort();
}

interface FactsAt {
  root: AbsolutePath;
  checkout: AbsolutePath;
}

export async function readCheckoutFacts(
  ports: CheckoutPorts,
  { root, checkout }: FactsAt,
  requiredHooks: readonly string[],
): Promise<CheckoutFacts> {
  return {
    inRepository: (await gitCommonDir(ports, root)) !== null,
    nodeModules: nodeModulesKind(ports, root),
    ...(await hookFacts(ports, checkout, requiredHooks)),
    coreBare: (await gitConfig(ports, root, 'core.bare')) === 'true',
    coreSymlinksDisabled: (await gitConfig(ports, root, 'core.symlinks')) === 'false',
    claudeRulesNotLinks: claudeRulesNotLinks(ports, root),
  };
}
