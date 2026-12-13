import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { Requirement } from '../plan/plan.types.ts';

export interface Capabilities {
  has(requirement: Requirement): boolean;
}

function packageScripts(ports: Pick<Ports, 'fs'>, root: AbsolutePath): Record<string, unknown> {
  const file = ports.fs.read(join(root, 'package.json') as AbsolutePath);
  if (file.kind !== 'text') return {};
  try {
    return (JSON.parse(file.text) as { scripts?: Record<string, unknown> }).scripts ?? {};
  } catch {
    return {};
  }
}

export function readCapabilities(ports: Pick<Ports, 'fs' | 'proc'>, root: AbsolutePath): Capabilities {
  const scripts = packageScripts(ports, root);
  return {
    has(requirement) {
      if ('script' in requirement) return typeof scripts[requirement.script] === 'string';
      if ('file' in requirement)
        return ports.fs.kindOf(join(root, requirement.file) as AbsolutePath, true) !== undefined;
      return ports.proc.which(requirement.bin, root) !== undefined;
    },
  };
}
