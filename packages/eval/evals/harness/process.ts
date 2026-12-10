import { spawn, type ChildProcess } from 'node:child_process';

const DEFAULT_KILL_GRACE_MILLISECONDS = 10_000;

export interface ProcessRequest {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly timeoutMilliseconds: number;
  /** How long a process gets after SIGTERM before SIGKILL. */
  readonly killGraceMilliseconds?: number;
}

export interface ProcessResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
  readonly timedOut: boolean;
}

function signalGroup(pid: number | undefined, signal: NodeJS.Signals): void {
  if (pid === undefined) return;
  try {
    process.kill(-pid, signal);
  } catch {
    // The group is already gone.
  }
}

interface Timeout {
  readonly fired: () => boolean;
  clear(): void;
}

/** SIGTERM at the timeout, SIGKILL after the grace period, both to the whole process group. */
function armTimeout(child: ChildProcess, request: ProcessRequest): Timeout {
  let fired = false;
  let hardKill: NodeJS.Timeout | undefined;
  const timer = setTimeout(() => {
    fired = true;
    signalGroup(child.pid, 'SIGTERM');
    hardKill = setTimeout(
      () => signalGroup(child.pid, 'SIGKILL'),
      request.killGraceMilliseconds ?? DEFAULT_KILL_GRACE_MILLISECONDS,
    );
  }, request.timeoutMilliseconds);
  return {
    fired: () => fired,
    clear: () => {
      clearTimeout(timer);
      clearTimeout(hardKill);
    },
  };
}

export function runProcess(request: ProcessRequest): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(request.command, [...request.args], {
      cwd: request.cwd,
      env: request.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    const timeout = armTimeout(child, request);
    child.on('error', (error) => {
      timeout.clear();
      reject(error);
    });
    child.on('close', (code) => {
      timeout.clear();
      signalGroup(child.pid, 'SIGKILL');
      resolve({ stdout, stderr, exitCode: code ?? -1, timedOut: timeout.fired() });
    });
  });
}
