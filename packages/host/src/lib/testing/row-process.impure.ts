import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import type { PreparedCommit } from '@hancrafted/kernel';
import { nodeClock } from '../node-clock.impure.ts';

const PAUSE_MILLISECONDS = 120;

export function processesWith(text: string): number[] {
  const { stdout } = spawnSync('/usr/bin/pgrep', ['-f', text], { encoding: 'utf8' });
  return stdout.split('\n').filter(Boolean).map(Number);
}

export const rowOf = ({ place }: PreparedCommit): number =>
  processesWith(`${dirname(place.preparedCopy ?? '')} 2$`)[0] ?? 0;

export async function holdRow(row: number): Promise<void> {
  process.kill(row, 'SIGSTOP');
  await nodeClock.sleep(PAUSE_MILLISECONDS);
  process.kill(row, 'SIGCONT');
}
