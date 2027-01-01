import path from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';

const checkout = sourceTreeRoot();
const packageRoot = path.join(checkout, 'packages/evals') as AbsolutePath;
const ports: Ports = nodePorts(treeAssets(checkout));
const SHIM_FILES = ['judge.mjs', 'exchange.mjs'];

export const promptfooBinary = path.join(checkout, 'node_modules/.bin/promptfoo');

export function stageJudgeShim(folder: AbsolutePath): string {
  for (const file of SHIM_FILES) {
    const source = ports.fs.read(path.join(packageRoot, 'assets', file) as AbsolutePath);
    if (source.kind === 'text') ports.fs.write(path.join(folder, file) as AbsolutePath, source.text);
  }
  const self = [ports.proc.self[0] ?? 'node', path.join(checkout, 'packages/cli/src/main.ts')];
  ports.fs.write(path.join(folder, 'run.json') as AbsolutePath, JSON.stringify({ self }));
  return path.join(folder, 'judge.mjs');
}
