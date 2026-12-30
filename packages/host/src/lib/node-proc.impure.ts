import { spawn, spawnSync, type StdioOptions } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import type { AbsolutePath, Proc, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { forgetGroup, isEnding, trackChildWithoutGroup, trackGroup } from './end-on-signal.impure.ts';
import { armDeadline, signalGroup } from './process-group.impure.ts';
import { collapseCaseVariants, shellCommandLine, toolFileNames } from './windows-spawn.pure.ts';

function stdioOf(request: ProcessRequest): StdioOptions {
  const output = request.output === 'capture' ? 'pipe' : 'inherit';
  return [request.input === undefined ? 'ignore' : 'pipe', output, output];
}

const isDetached = (request: ProcessRequest, platform: string): boolean =>
  request.timeoutMilliseconds !== undefined && platform !== 'win32';

function launch(request: ProcessRequest, platform: string) {
  const options = { cwd: request.cwd, stdio: stdioOf(request), detached: isDetached(request, platform) };
  if (platform !== 'win32') return spawn(request.command, request.args, { ...options, env: request.environment });
  const env = collapseCaseVariants(request.environment);
  return spawn(shellCommandLine(request.command, request.args), { ...options, env, shell: true });
}

function launchTracked(request: ProcessRequest, platform: string) {
  const child = launch(request, platform);
  const { pid } = child;
  if (pid === undefined) return { child, endGroup: () => undefined };
  if (!isDetached(request, platform)) {
    trackChildWithoutGroup(child);
    return { child, endGroup: () => undefined };
  }
  trackGroup(pid);
  const endGroup = (): void => {
    signalGroup(pid, 'SIGKILL');
    forgetGroup(pid);
  };
  return { child, endGroup };
}

const leaveToTheExitCode = (): void => undefined;

function run(request: ProcessRequest, platform: string): Promise<ProcessResult> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    if (isEnding()) return;
    const { child, endGroup } = launchTracked(request, platform);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout?.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr?.on('data', (chunk: Buffer) => err.push(chunk));
    const deadline = armDeadline(child, request);
    child.on('error', (error) => {
      deadline?.clear();
      reject(error);
    });
    child.on('close', (code) => {
      deadline?.clear();
      if (isEnding()) return;
      endGroup();
      resolve({
        code,
        stdout: Buffer.concat(out).toString('utf8'),
        stderr: Buffer.concat(err).toString('utf8'),
        milliseconds: Date.now() - started,
        ...(deadline === undefined ? {} : { timedOut: deadline.fired() }),
      });
    });
    child.stdin?.on('error', leaveToTheExitCode);
    if (request.input !== undefined) child.stdin?.end(request.input);
  });
}

function executable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function which(tool: string, cwd: AbsolutePath, platform: string): AbsolutePath | undefined {
  const folders = [join(cwd, 'node_modules', '.bin'), ...(process.env.PATH ?? '').split(delimiter)];
  const candidates = folders.flatMap((folder) => toolFileNames(tool, platform).map((name) => join(folder, name)));
  return candidates.find(executable) as AbsolutePath | undefined;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM';
  }
}

function startTime(pid: number, platform: string, timeZone: 'UTC' | undefined): string | undefined {
  if (platform === 'win32' || !isAlive(pid)) return undefined;
  const run = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], {
    encoding: 'utf8',
    env: { ...process.env, LC_ALL: 'C', ...(timeZone === undefined ? {} : { TZ: timeZone }) },
  });
  const started = run.status === 0 ? run.stdout.trim() : '';
  return started === '' ? undefined : started;
}

export function createNodeProc(platform: string, self: readonly string[] = [process.execPath]): Proc {
  return {
    run: (request) => run(request, platform),
    which: (tool, cwd) => which(tool, cwd, platform),
    self,
    pid: process.pid,
    isAlive,
    startTime: (pid, timeZone) => startTime(pid, platform, timeZone),
  } satisfies Proc;
}
