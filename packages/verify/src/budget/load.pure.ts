import type { Lease } from '@hancrafted/kernel';

export function testArgs(lease: Pick<Lease, 'cpu'>, reportFile?: string): string[] {
  const args = [`--maxWorkers=${lease.cpu}`];
  if (reportFile !== undefined) args.push('--reporter=default', '--reporter=json', `--outputFile.json=${reportFile}`);
  return args;
}
