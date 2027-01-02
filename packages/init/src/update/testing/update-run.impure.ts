import { nodePorts } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, InterruptSignal, Io, Ports, ProcessRequest } from '@hancrafted/kernel';

import { setupAt } from '../../config/project-setup.testing.ts';
import { createInitCommand, createUpdateCommand } from '../../index.ts';
import { fakeInstalls, SILENT, withPinnedGitConfig } from '../../testing.ts';
import { CURRENT_ASSETS } from './shipped-assets.impure.ts';
import type { Behaviour, Answer, Sinks } from './update-run.types.ts';

export const VERSION = '9.9.9';

export const NEXT = '9.9.10';

type FireSignal = (signal: InterruptSignal) => void;

function procFor(real: Ports, behaviour: Behaviour, { foreign, order }: Sinks): Ports['proc'] {
  const installs = fakeInstalls(real, { userConfig: behaviour.npmrc });
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return real.proc.run(request);
    foreign.push(request);
    order.push(`run ${request.command}`);
    if (request.command === behaviour.failing) return { ...SILENT, code: 1 };
    return installs(request) ?? SILENT;
  };
  return { ...real.proc, run };
}

function fsFor(real: Ports, behaviour: Behaviour, { writes, order, fire }: Sinks & { fire: FireSignal }): Ports['fs'] {
  const write = (path: AbsolutePath, text: string, mode?: number): void => {
    if (behaviour.failWrite?.(path) === true) throw new Error(`disk refused ${path}`);
    writes.push(path);
    order.push(`write ${path}`);
    real.fs.write(path, text, mode);
    behaviour.onWrite?.(path, fire);
  };
  const remove = (path: AbsolutePath): void => {
    if (behaviour.failRemove?.(path) === true) throw new Error(`disk refused to remove ${path}`);
    real.fs.remove(path);
  };
  return { ...real.fs, write, remove };
}

function machineFor(real: Ports, behaviour: Behaviour, handlers: FireSignal[]): Ports['machine'] {
  const onInterrupt = (handler: FireSignal) => {
    handlers.push(handler);
    return () => undefined;
  };
  const pathFirst: Record<string, string> =
    behaviour.firstOnPath === undefined ? {} : { PATH: `${behaviour.firstOnPath}:${process.env.PATH}` };
  const path = behaviour.gitMissing === true ? { PATH: '/nowhere' } : pathFirst;
  const baseEnvironment: typeof real.machine.baseEnvironment = (extra = {}, omit) =>
    real.machine.baseEnvironment({ ...path, ...extra }, omit);
  return { ...real.machine, baseEnvironment, onInterrupt };
}

function portsFor(behaviour: Behaviour, sinks: Sinks): Ports {
  const real = nodePorts(behaviour.assets ?? CURRENT_ASSETS);
  const handlers: FireSignal[] = [];
  const fire: FireSignal = (signal) => handlers.forEach((handler) => handler(signal));
  return withPinnedGitConfig({
    ...real,
    machine: machineFor(real, behaviour, handlers),
    proc: procFor(real, behaviour, sinks),
    fs: fsFor(real, behaviour, { ...sinks, fire }),
  });
}

type Factory = typeof createInitCommand | typeof createUpdateCommand;

export async function drive(
  { command, cwd, argv }: { command: 'init' | 'update'; cwd: string; argv: string[] },
  behaviour: Behaviour,
): Promise<Answer> {
  const sinks: Sinks = { writes: [], foreign: [], order: [] };
  const ports = portsFor(behaviour, sinks);
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const make: Factory = command === 'init' ? createInitCommand : createUpdateCommand;
  const code = await make(ports, setupAt(ports, cwd, behaviour.version ?? VERSION)).run(
    argv,
    io,
    placeAt(cwd as AbsolutePath),
  );
  return { code, out, err, ...sinks };
}

export const runUpdate = (cwd: string, argv: string[] = [], behaviour: Behaviour = {}): Promise<Answer> =>
  drive({ command: 'update', cwd, argv }, behaviour);
