import type { Capabilities } from './capabilities.types.ts';
import { dirname, join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { isRecord } from '../lib/json.pure.ts';
import { runGit } from './git-facts.impure.ts';
import {
  configuresLintStaged,
  LINT_STAGED_CONFIG_NAMES,
  LINT_STAGED_LS_FILES,
  listedConfigPaths,
} from './lint-staged-config.pure.ts';
import { readPackageJson } from './package-json.impure.ts';

type CapabilityPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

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

export function readCapabilities(ports: CapabilityPorts, root: AbsolutePath): Capabilities {
  const { scripts: declared } = readPackageJson(ports, root);
  const scripts = isRecord(declared) ? declared : {};
  const exists = (file: string): boolean => ports.fs.kindOf(join(root, file) as AbsolutePath, true) !== undefined;
  return {
    async has(requirement) {
      if ('script' in requirement) return typeof scripts[requirement.script] === 'string';
      if ('file' in requirement) return exists(requirement.file);
      const installed = ports.proc.which(requirement.bin, root) !== undefined;
      return installed && (requirement.config === undefined || (await lintStagedConfigured(ports, root)));
    },
  };
}
