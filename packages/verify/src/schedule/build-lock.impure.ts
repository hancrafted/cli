import type {
  BuildLockHolder,
  BuildLockPorts,
  BuildLockRequest,
  BuildLockVerdict,
  HolderNow,
} from './build-lock.types.ts';
import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import {
  buildLockLitter,
  buildLockVerdict,
  encodeHolder,
  HOLDER_FILE,
  lockFolderName,
  parseHolder,
  RELEASED_FILE,
  stagingName,
  takeoverLine,
  topGeneration,
  waitLine,
} from './build-lock.pure.ts';

const POLL_MILLISECONDS = 500;

let stagingsMade = 0;

interface Seat {
  readonly request: BuildLockRequest;
  readonly folder: AbsolutePath;
  readonly holder: BuildLockHolder;
}

export function buildLockFolder(ports: BuildLockPorts, root: AbsolutePath): AbsolutePath {
  const real = ports.fs.realPath(root) ?? root;
  return join(ports.machine.stateDirectory, 'verify-locks', lockFolderName(ports.hash.sha256(real))) as AbsolutePath;
}

const generationPath = ({ folder }: Seat, generation: number | string): AbsolutePath =>
  join(folder, String(generation)) as AbsolutePath;

function holderAt(seat: Seat, generation: number): BuildLockHolder | undefined {
  const read = seat.request.ports.fs.read(join(generationPath(seat, generation), HOLDER_FILE) as AbsolutePath);
  return read.kind === 'text' ? parseHolder(read.text) : undefined;
}

function holderNow({ proc }: BuildLockPorts, holder: BuildLockHolder | undefined): HolderNow {
  const alive = holder !== undefined && proc.isAlive(holder.pid);
  return { alive, startUtc: alive ? proc.startTime(holder.pid, 'UTC') : undefined };
}

interface Observed {
  readonly top: number | undefined;
  readonly holder: BuildLockHolder | undefined;
  readonly verdict: BuildLockVerdict;
}

function observe(seat: Seat): Observed {
  const { ports } = seat.request;
  const top = topGeneration((ports.fs.list(seat.folder) ?? []).map(({ name }) => name));
  const holder = top === undefined ? undefined : holderAt(seat, top);
  return { top, holder, verdict: buildLockVerdict(holder, holderNow(ports, holder)) };
}

function claim(seat: Seat, generation: number): boolean {
  const { fs, proc, clock } = seat.request.ports;
  stagingsMade += 1;
  const staging = generationPath(seat, stagingName(`${proc.pid}-${clock.now()}-${stagingsMade}`));
  fs.makeDirectory(staging, false);
  fs.write(join(staging, HOLDER_FILE) as AbsolutePath, encodeHolder(seat.holder));
  if (fs.rename(staging, generationPath(seat, generation)) === 'renamed') return true;
  fs.remove(staging);
  return false;
}

function announce(seat: Seat, { verdict, holder }: Observed): void {
  const { io, label, root } = seat.request;
  if (holder === undefined) return;
  if (verdict === 'wait') io.out(`${waitLine(label, holder, root)}\n`);
  if (verdict === 'take-over') io.out(`${takeoverLine(label, holder, root)}\n`);
}

async function enter(seat: Seat): Promise<number> {
  const { ports } = seat.request;
  ports.fs.makeDirectory(seat.folder, false);
  let announced: number | undefined;
  for (;;) {
    const observed = observe(seat);
    if (announced !== observed.top || observed.verdict === 'take-over') announce(seat, observed);
    announced = observed.top;
    if (observed.verdict === 'wait') {
      await ports.clock.sleep(POLL_MILLISECONDS);
      continue;
    }
    const next = (observed.top ?? 0) + 1;
    if (claim(seat, next)) return next;
  }
}

function sweep(seat: Seat, holding: number): void {
  const { fs, clock } = seat.request.ports;
  const now = clock.now();
  for (const { name } of fs.list(seat.folder) ?? []) {
    const path = generationPath(seat, name);
    if (buildLockLitter({ name, modifiedAt: fs.modifiedAt(path) }, holding, now)) fs.remove(path);
  }
}

function release(seat: Seat, holding: number): void {
  const path = generationPath(seat, holding);
  seat.request.ports.fs.rename(join(path, HOLDER_FILE) as AbsolutePath, join(path, RELEASED_FILE) as AbsolutePath);
}

export async function underBuildLock<T>(request: BuildLockRequest, body: () => Promise<T>): Promise<T> {
  const { ports, label, steps, root } = request;
  const { pid } = ports.proc;
  const holder: BuildLockHolder = { pid, startUtc: ports.proc.startTime(pid, 'UTC'), label, steps };
  const seat: Seat = { request, folder: buildLockFolder(ports, root), holder };
  const holding = await enter(seat);
  try {
    sweep(seat, holding);
    return await body();
  } finally {
    release(seat, holding);
  }
}
