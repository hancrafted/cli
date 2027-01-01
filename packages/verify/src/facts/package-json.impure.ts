import { join } from 'node:path';

import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { isRecord, parseJson } from '../lib/json.pure.ts';

export function readPackageJson(ports: Pick<Ports, 'fs'>, root: AbsolutePath): Record<string, unknown> {
  const file = ports.fs.read(join(root, 'package.json') as AbsolutePath);
  const parsed = file.kind === 'text' ? parseJson(file.text) : undefined;
  return isRecord(parsed) ? parsed : {};
}
