import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Clock, LeaseOwner, SlotPool } from '@hancrafted/kernel';
import { slotPool } from '@hancrafted/slots';

const LONGEST_WAIT_MILLISECONDS = 600_000;

export interface MemoryHardware {
  readonly cores?: number;
  readonly idlePercent?: number;
  readonly capacity?: number;
  readonly pushReserve?: number;
}

export interface Behaviour {
  readonly sendsHeartbeats?: () => boolean;
  readonly whenTimePasses?: (now: number) => void;
}

export interface MemoryMachine {
  readonly clock: Clock;
  readonly poolOfProcess: (pid: number, behaviour?: Behaviour) => SlotPool;
  readonly kill: (pid: number) => void;
}

export function memoryMachine(hardware: MemoryHardware = {}): MemoryMachine {
  const { cores = 8, idlePercent = 100, capacity = 4, pushReserve = 0 } = hardware;
  const killed = new Set<number>();
  const ports = memoryPorts({ cores, isAlive: (pid) => !killed.has(pid) });
  let readings = 0;
  const cpuTimes = () => {
    readings += 1;
    return [{ idle: readings * idlePercent, busy: readings * (100 - idlePercent) }];
  };
  const poolOfProcess = (pid: number, { sendsHeartbeats = () => true, whenTimePasses }: Behaviour = {}): SlotPool => {
    const clock = {
      ...ports.clock,
      repeat: (milliseconds: number, task: () => void) =>
        ports.clock.repeat(milliseconds, () => {
          if (!killed.has(pid) && sendsHeartbeats()) task();
        }),
      async sleep(milliseconds: number) {
        if (ports.clock.now() > LONGEST_WAIT_MILLISECONDS) throw new Error('waited without end');
        await ports.clock.sleep(milliseconds);
        whenTimePasses?.(ports.clock.now());
      },
    };
    const machine = { ...ports.machine, cpuTimes };
    return slotPool({ ...ports, clock, machine, proc: { ...ports.proc, pid } }, { capacity, pushReserve });
  };
  return { clock: ports.clock, poolOfProcess, kill: (pid) => void killed.add(pid) };
}

export const ownerOf = (label: string): LeaseOwner => {
  const folder = `/${label}` as AbsolutePath;
  return { repo: folder, worktree: folder, label };
};

export const holders = (pool: SlotPool): string[] => pool.snapshot().holders.map(({ owner }) => owner.label);

export async function letPass(clock: Clock, seconds: number): Promise<void> {
  for (let second = 0; second < seconds; second += 1) {
    await clock.sleep(1_000);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
