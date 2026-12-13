import { spawn, type StdioOptions } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import type { AbsolutePath, Proc, ProcessRequest, ProcessResult } from '@hancrafted/kernel';

function stdioOf(request: ProcessRequest): StdioOptions {
  const output = request.output === 'capture' ? 'pipe' : 'inherit';
  return [request.input === undefined ? 'ignore' : 'pipe', output, output];
}

function run(request: ProcessRequest): Promise<ProcessResult> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(request.command, request.args, {
      cwd: request.cwd,
      env: request.environment,
      stdio: stdioOf(request),
    });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout?.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr?.on('data', (chunk: Buffer) => err.push(chunk));
    child.on('error', reject);
    child.on('close', (code) =>
      resolve({
        code,
        stdout: Buffer.concat(out).toString('utf8'),
        stderr: Buffer.concat(err).toString('utf8'),
        milliseconds: Date.now() - started,
      }),
    );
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

function which(tool: string, cwd: AbsolutePath): AbsolutePath | undefined {
  const folders = [join(cwd, 'node_modules', '.bin'), ...(process.env.PATH ?? '').split(delimiter)];
  const found = folders.map((folder) => join(folder, tool)).find(executable);
  return found as AbsolutePath | undefined;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM';
  }
}

export const nodeProc = { run, which, pid: process.pid, isAlive } satisfies Proc;
