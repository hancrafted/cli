import { type ChildProcess, spawn } from 'node:child_process';

import { excerpt, GIT_ISOLATION } from './adopter-eval-environment.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 120_000;
let running: ChildProcess | undefined;

export interface Invocation {
  command: string;
  args: readonly string[];
  cwd: string;
  path?: string;
  environment?: Readonly<Record<string, string>>;
  timeoutMilliseconds?: number;
}

export interface Result {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

function environment(path: string, extra: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  return { ...Object.fromEntries(kept), ...GIT_ISOLATION, ...extra, PATH: path };
}

function killGroup(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
}

export function invoke(invocation: Invocation): Promise<Result> {
  const { command, args, cwd, path = process.env.PATH ?? '', environment: extra = {} } = invocation;
  return new Promise((settle) => {
    const child = spawn(command, args, {
      cwd,
      env: environment(path, extra),
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    running = child;
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => void (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => void (stderr += chunk));
    const timer = setTimeout(() => killGroup(child), invocation.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS);
    child.on('error', (error) => {
      clearTimeout(timer);
      settle({ code: null, signal: null, stdout, stderr: `${stderr}${error.message}` });
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      settle({ code, signal, stdout, stderr });
    });
  });
}

export function note(label: string, result: Result): string {
  const lines = [`${label}: exit ${result.code ?? result.signal}`];
  if (result.stderr.trim() !== '') lines.push(`stderr: ${excerpt(result.stderr)}`);
  if (result.stdout.trim() !== '') lines.push(`stdout: ${excerpt(result.stdout)}`);
  return lines.join('\n  ');
}

export async function stopRunning(): Promise<void> {
  const child = running;
  if (child === undefined || child.exitCode !== null) return;
  const closed = new Promise((done) => child.once('close', done));
  killGroup(child);
  await closed;
}
