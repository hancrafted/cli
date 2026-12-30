import { join } from 'node:path';
import type { AbsolutePath, EpochMilliseconds, Ports } from '@hancrafted/kernel';
import { busyCoresBetween, coloursFor, historyWith, slotsByCheckoutOf } from './history.pure.ts';
import type { ColourByCheckout, PoolSize, Sample, SlotMonitor } from './monitor.types.ts';
import { holdersOf, waitersOf } from './pool-records.pure.ts';
import { poolSizeOf } from './pool-size.pure.ts';
import { processLoadsOf } from './process-loads.pure.ts';

type MonitorPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'>;

const SIZE_REFRESH_MILLISECONDS = 30_000;
const SLOT_COMMAND = ['packages/cli/src/main.ts', 'slot'];

function textsIn({ fs, machine }: MonitorPorts, folder: string): string[] {
  const path = join(machine.stateDirectory, 'slots', folder);
  return (fs.list(path as AbsolutePath) ?? [])
    .filter(({ name }) => name.endsWith('.json'))
    .map(({ name }) => fs.read(join(path, name) as AbsolutePath))
    .flatMap((read) => (read.kind === 'text' ? [read.text] : []));
}

async function outputOf({ proc, machine }: MonitorPorts, cwd: AbsolutePath, command: readonly string[]) {
  const [name = '', ...args] = command;
  const environment = machine.baseEnvironment();
  const run = await proc.run({ command: name, args, cwd, environment, output: 'capture' }).catch(() => undefined);
  return run?.stdout ?? '';
}

function sizeReader(ports: MonitorPorts, root: AbsolutePath): () => Promise<PoolSize | undefined> {
  let size: PoolSize | undefined;
  let readAt = -Infinity;
  return async () => {
    if (ports.clock.now() - readAt < SIZE_REFRESH_MILLISECONDS) return size;
    size = poolSizeOf(await outputOf(ports, root, ['node', ...SLOT_COMMAND]));
    readAt = ports.clock.now();
    return size;
  };
}

function standingOf(ports: MonitorPorts, at: EpochMilliseconds) {
  const liveness = { now: at, isAlive: (pid: number) => ports.proc.isAlive(pid) };
  return {
    holders: holdersOf(textsIn(ports, 'leases'), liveness),
    waiters: waitersOf(textsIn(ports, 'tickets'), liveness),
  };
}

export function createSlotMonitor(ports: MonitorPorts, root: AbsolutePath): SlotMonitor {
  const { clock, machine } = ports;
  const readSize = sizeReader(ports, root);
  let cpuTimes = machine.cpuTimes();
  let history: readonly Sample[] = [];
  let colours: ColourByCheckout = new Map();
  return {
    async sample() {
      const size = await readSize();
      const loads = processLoadsOf(await outputOf(ports, root, ['ps', '-axo', 'pcpu=,command=']));
      const latestCpuTimes = machine.cpuTimes();
      const at = clock.now();
      const { holders, waiters } = standingOf(ports, at);
      const busyCores = busyCoresBetween(cpuTimes, latestCpuTimes);
      cpuTimes = latestCpuTimes;
      const slotsByCheckout = slotsByCheckoutOf(holders);
      history = historyWith(history, { at, slotsByCheckout, waiting: waiters.length, busyCores });
      colours = coloursFor(colours, history);
      return { at, size, cores: machine.cores, holders, waiters, loads, history, colours };
    },
  };
}
