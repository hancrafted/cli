import type { Capabilities } from './capabilities.types.ts';
import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { isRecord } from '../lib/json.pure.ts';
import { readPackageJson } from './package-json.impure.ts';

export function readCapabilities(ports: Pick<Ports, 'fs' | 'proc'>, root: AbsolutePath): Capabilities {
  const { scripts: declared } = readPackageJson(ports, root);
  const scripts = isRecord(declared) ? declared : {};
  return {
    has(requirement) {
      if ('script' in requirement) return typeof scripts[requirement.script] === 'string';
      if ('file' in requirement)
        return ports.fs.kindOf(join(root, requirement.file) as AbsolutePath, true) !== undefined;
      return ports.proc.which(requirement.bin, root) !== undefined;
    },
  };
}
