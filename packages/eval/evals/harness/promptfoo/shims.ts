import type { Ports } from '@hancrafted/kernel';
import { assetId, under } from '../absolute.pure.ts';
import { RUN_FILE, type RunFolder } from '../results-folder.ts';
import type { Shims } from './run-config.pure.ts';
import type { RunContext } from './shim-protocol.pure.ts';

const SHIM_ASSETS = {
  'provider.mjs': assetId('packages/eval/assets/provider.mjs'),
  'judge.mjs': assetId('packages/eval/assets/judge.mjs'),
  'exchange.mjs': assetId('packages/eval/assets/exchange.mjs'),
  'baseline-cases.mjs': assetId('packages/eval/assets/baseline-cases.mjs'),
} as const;

export function writeShims(ports: Pick<Ports, 'fs' | 'assets'>, run: RunFolder, context: RunContext): Shims {
  for (const [name, id] of Object.entries(SHIM_ASSETS)) ports.fs.write(under(run.path, name), ports.assets.text(id));
  ports.fs.write(under(run.path, RUN_FILE), `${JSON.stringify(context, null, 2)}\n`);
  return {
    provider: under(run.path, 'provider.mjs'),
    judge: under(run.path, 'judge.mjs'),
    baselineCases: under(run.path, 'baseline-cases.mjs'),
  };
}
