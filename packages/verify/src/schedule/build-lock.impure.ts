import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import {
  buildLockLitter,
  buildLockVerdict,
  encodeHolder,
  HOLDER_FILE,
  laterGenerationExists,
  nextAnnouncement,
  lockFolderName,
  parseHolder,
  RELEASED_FILE,
  stagingName,
  systemErrorCode,
  takeoverLine,
  topGeneration,
  uncleanLine,
  unavailableLine,
  unreleasedLine,
  waitLine,
} from './build-lock.pure.ts';
import type {
  Announcement,
  BuildLockHolder,
  BuildLockPorts,
  BuildLockRequest,
  HolderNow,
  Observed,
} from './build-lock.types.ts';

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

function generationNames(seat: Seat): string[] {
  const entries = seat.request.ports.fs.list(seat.folder);
  if (entries === undefined) throw Object.assign(new Error(`cannot list ${seat.folder}`), { code: 'unreadable' });
  return entries.map(({ name }) => name);
}

function observe(seat: Seat): Observed {
  const { ports } = seat.request;
  const top = topGeneration(generationNames(seat));
  const holder = top === undefined ? undefined : holderAt(seat, top);
  return { top, holder, verdict: buildLockVerdict(holder, holderNow(ports, holder), seat.holder.pid) };
}

function release(seat: Seat, holding: number): void {
  const path = generationPath(seat, holding);
  seat.request.ports.fs.rename(join(path, HOLDER_FILE) as AbsolutePath, join(path, RELEASED_FILE) as AbsolutePath);
}

function claim(seat: Seat, generation: number): boolean {
  const { fs, proc, clock } = seat.request.ports;
  stagingsMade += 1;
  const staging = generationPath(seat, stagingName(`${proc.pid}-${clock.now()}-${stagingsMade}`));
  fs.makeDirectory(staging, false);
  fs.write(join(staging, HOLDER_FILE) as AbsolutePath, encodeHolder(seat.holder));
  if (fs.rename(staging, generationPath(seat, generation)) !== 'renamed') {
    fs.remove(staging);
    return false;
  }
  if (!laterGenerationExists(generationNames(seat), generation)) return true;
  release(seat, generation);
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
  let announced: Announcement | undefined;
  for (;;) {
    const observed = observe(seat);
    const next = nextAnnouncement(announced, observed, ports.clock.now());
    if (next.due) announce(seat, observed);
    announced = next.announcement;
    if (observed.verdict !== 'wait') {
      const generation = (observed.top ?? 0) + 1;
      if (claim(seat, generation)) return generation;
    }
    await ports.clock.sleep(POLL_MILLISECONDS);
  }
}

function sweep(seat: Seat, holding: number): void {
  const { fs, clock } = seat.request.ports;
  const now = clock.now();
  for (const name of generationNames(seat)) {
    const path = generationPath(seat, name);
    if (buildLockLitter({ name, modifiedAt: fs.modifiedAt(path) }, holding, now)) fs.remove(path);
  }
}

async function failingOpen<T>(
  request: BuildLockRequest,
  line: (label: string, code: string) => string,
  action: () => T | Promise<T>,
): Promise<T | undefined> {
  try {
    return await action();
  } catch (error) {
    const code = systemErrorCode(error);
    if (code === undefined) throw error;
    request.io.out(`${line(request.label, code)}\n`);
    return undefined;
  }
}

async function takeSeat(request: BuildLockRequest): Promise<{ seat: Seat; holding: number }> {
  const { ports, label, steps, root } = request;
  const { pid } = ports.proc;
  const holder: BuildLockHolder = { pid, startUtc: ports.proc.startTime(pid, 'UTC'), label, steps };
  const seat: Seat = { request, folder: buildLockFolder(ports, root), holder };
  return { seat, holding: await enter(seat) };
}

export async function underBuildLock<T>(request: BuildLockRequest, body: () => Promise<T>): Promise<T> {
  const taken = await failingOpen(request, unavailableLine, () => takeSeat(request));
  if (taken !== undefined) await failingOpen(request, uncleanLine, () => sweep(taken.seat, taken.holding));
  try {
    return await body();
  } finally {
    if (taken !== undefined) await failingOpen(request, unreleasedLine, () => release(taken.seat, taken.holding));
  }
}
