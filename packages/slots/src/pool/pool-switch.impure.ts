import { join } from 'node:path';

import type { AbsolutePath, Fs, SlotPool } from '@hancrafted/kernel';

import { stagingName } from '../mutex/lock-state.pure.ts';
import type { PoolSwitch, WithoutPool } from './pool.types.ts';
import { poolOffLine, unwritableReason } from './unwritable.pure.ts';

const FOLDERS = ['leases', 'tickets', 'mutex'];

interface Place {
  readonly fs: Fs;
  readonly root: AbsolutePath;
  readonly token: string;
}

function tryToWrite({ fs, root, token }: Place): void {
  for (const name of FOLDERS) {
    const folder = join(root, name) as AbsolutePath;
    const probe = join(folder, `${stagingName(token)}.tmp`) as AbsolutePath;
    fs.makeDirectory(folder, false);
    fs.write(probe, '');
    fs.remove(probe);
  }
}

// decision: ARCH-005 §2.4
export function poolSwitch(place: Place, withoutPool: WithoutPool | undefined): PoolSwitch {
  let isOff = false;
  let isProbed = false;
  const turnsOff = (error: unknown): boolean => {
    const reason = unwritableReason(error);
    if (withoutPool === undefined || reason === undefined) return false;
    if (!isOff) withoutPool.say(poolOffLine(place.root, reason));
    isOff = true;
    return true;
  };
  const probeOnce = (): void => {
    if (isProbed || withoutPool === undefined) return;
    isProbed = true;
    try {
      tryToWrite(place);
    } catch (error) {
      turnsOff(error);
    }
  };
  return {
    turnsOff,
    replacement: (): SlotPool | undefined => {
      probeOnce();
      return isOff ? withoutPool?.pool : undefined;
    },
  };
}
