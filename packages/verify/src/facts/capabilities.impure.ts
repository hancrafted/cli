import { dirname, join } from 'node:path';

import type { AbsolutePath, EntryKind, Ports } from '@hancrafted/kernel';

import { isRecord } from '../lib/json.pure.ts';
import type { BinNeed } from '../plan/plan.types.ts';
import type { Capabilities } from './capabilities.types.ts';
import { runGit } from './git-facts.impure.ts';
import {
  configuresLintStaged,
  LINT_STAGED_CONFIG_NAMES,
  LINT_STAGED_LS_FILES,
  listedConfigPaths,
} from './lint-staged-config.pure.ts';
import { readPackageJson } from './package-json.impure.ts';
import { TSC_LIST_FILES, TYPESCRIPT_LS_FILES, tscFoundInputs } from './typescript-input.pure.ts';

type CapabilityPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

const ARCHGATE_ADRS_FOLDER = '.archgate/adrs';
const TSCONFIG_FILE = 'tsconfig.json';

interface Sought {
  path: string;
  kind: EntryKind;
}

function existsHereOrAbove(ports: CapabilityPorts, from: AbsolutePath, { path, kind }: Sought): boolean {
  for (let folder = from; ; folder = dirname(folder) as AbsolutePath) {
    if (ports.fs.kindOf(join(folder, path) as AbsolutePath, true) === kind) return true;
    if (dirname(folder) === folder) return false;
  }
}

async function gitListedConfigs(ports: CapabilityPorts, root: AbsolutePath): Promise<AbsolutePath[]> {
  const run = await runGit(ports, root, LINT_STAGED_LS_FILES);
  if (run.status !== 0) return [];
  return listedConfigPaths(run.stdout).map((path) => join(root, path) as AbsolutePath);
}

function nearestConfigs(ports: CapabilityPorts, from: AbsolutePath): AbsolutePath[] {
  for (let folder = from; ; folder = dirname(folder) as AbsolutePath) {
    const found = LINT_STAGED_CONFIG_NAMES.map((name) => join(folder, name) as AbsolutePath).filter(
      (path) => ports.fs.kindOf(path, true) !== undefined,
    );
    if (found.length > 0 || dirname(folder) === folder) return found;
  }
}

async function lintStagedConfigured(ports: CapabilityPorts, root: AbsolutePath): Promise<boolean> {
  const paths = new Set([...(await gitListedConfigs(ports, root)), ...nearestConfigs(ports, root)]);
  return configuresLintStaged(
    [...paths].map((path) => {
      const file = ports.fs.read(path);
      return { path, text: file.kind === 'text' ? file.text : undefined };
    }),
  );
}

async function tscFindsInputs(ports: CapabilityPorts, root: AbsolutePath, tsc: AbsolutePath): Promise<boolean> {
  const request = { command: tsc, args: TSC_LIST_FILES, cwd: root, environment: ports.machine.baseEnvironment() };
  try {
    const run = await ports.proc.run({ ...request, output: 'capture' });
    return tscFoundInputs(`${run.stdout}${run.stderr}`);
  } catch {
    return true;
  }
}

async function typescriptInput(ports: CapabilityPorts, root: AbsolutePath, tsc: AbsolutePath): Promise<boolean> {
  const listed = await runGit(ports, root, TYPESCRIPT_LS_FILES);
  if (listed.status === 0 && listed.stdout !== '') return true;
  if (!existsHereOrAbove(ports, root, { path: TSCONFIG_FILE, kind: 'file' })) return false;
  return tscFindsInputs(ports, root, tsc);
}

type NeedCheck = (ports: CapabilityPorts, root: AbsolutePath, bin: AbsolutePath) => Promise<boolean>;

const NEED_CHECKS: Record<BinNeed, NeedCheck> = {
  'lint-staged-config': (ports, root) => lintStagedConfigured(ports, root),
  'typescript-input': typescriptInput,
  'archgate-project': async (ports, root) =>
    existsHereOrAbove(ports, root, { path: ARCHGATE_ADRS_FOLDER, kind: 'directory' }),
};

export function readCapabilities(ports: CapabilityPorts, root: AbsolutePath): Capabilities {
  const { scripts: declared } = readPackageJson(ports, root);
  const scripts = isRecord(declared) ? declared : {};
  const exists = (file: string): boolean => ports.fs.kindOf(join(root, file) as AbsolutePath, true) !== undefined;
  return {
    async has(requirement) {
      if ('script' in requirement) return typeof scripts[requirement.script] === 'string';
      if ('file' in requirement) return exists(requirement.file);
      const bin = ports.proc.which(requirement.bin, root);
      if (bin === undefined) return false;
      return requirement.needs === undefined || NEED_CHECKS[requirement.needs](ports, root, bin);
    },
  };
}
