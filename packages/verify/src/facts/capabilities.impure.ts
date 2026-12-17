import type { ToolConfig } from '../plan/plan.types.ts';
import type { Capabilities } from './capabilities.types.ts';
import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { isRecord } from '../lib/json.pure.ts';
import { readPackageJson } from './package-json.impure.ts';

export function readCapabilities(ports: Pick<Ports, 'fs' | 'proc'>, root: AbsolutePath): Capabilities {
  const packageJson = readPackageJson(ports, root);
  const { scripts: declared } = packageJson;
  const scripts = isRecord(declared) ? declared : {};
  const exists = (file: string): boolean => ports.fs.kindOf(join(root, file) as AbsolutePath, true) !== undefined;
  const configured = ({ files, packageKey }: ToolConfig): boolean =>
    packageJson[packageKey] !== undefined || files.some(exists);
  return {
    has(requirement) {
      if ('script' in requirement) return typeof scripts[requirement.script] === 'string';
      if ('file' in requirement) return exists(requirement.file);
      const installed = ports.proc.which(requirement.bin, root) !== undefined;
      return installed && (requirement.config === undefined || configured(requirement.config));
    },
  };
}
