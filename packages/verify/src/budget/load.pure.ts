import type { Lease } from '@hancrafted/kernel';

const IDLE_TIMEOUT_MILLISECONDS = 5_000;
const MAX_TIMEOUT_MILLISECONDS = 20_000;

function testTimeoutMilliseconds(timeoutScale: number): number {
  return Math.min(Math.round(IDLE_TIMEOUT_MILLISECONDS * timeoutScale), MAX_TIMEOUT_MILLISECONDS);
}

export function testArgs(lease: Pick<Lease, 'cpu' | 'timeoutScale'>, reportFile?: string): string[] {
  const args = [`--maxWorkers=${lease.cpu}`, `--testTimeout=${testTimeoutMilliseconds(lease.timeoutScale)}`];
  if (reportFile !== undefined) args.push('--reporter=default', '--reporter=json', `--outputFile.json=${reportFile}`);
  return args;
}
