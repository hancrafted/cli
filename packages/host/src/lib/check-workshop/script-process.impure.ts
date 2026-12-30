import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';
import { forgetGroup, trackGroup } from '../end-on-signal.impure.ts';
import { signalGroup } from '../process-group.impure.ts';
import type { ScriptEnd, ScriptProcess, ScriptStart } from './check-workshop.types.ts';
import { endOfOutput, OUTPUT_BYTES_KEPT } from './script-output.pure.ts';

const SHELL = '/bin/sh';

const JOIN_OUTPUT_AND_ERRORS = ['-c', 'exec "$@" 2>&1', 'sh'];

const LAST_OUTPUT_WAIT_MILLISECONDS = 1000;

function endOf(stream: Readable): () => Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  stream.on('data', (chunk: Buffer) => {
    chunks.push(chunk);
    size += chunk.length;
    while (size - (chunks[0]?.length ?? 0) >= OUTPUT_BYTES_KEPT) size -= chunks.shift()?.length ?? 0;
  });
  const closed = new Promise<void>((resolve) => stream.once('close', resolve));
  return async () => {
    const timer = setTimeout(() => stream.destroy(), LAST_OUTPUT_WAIT_MILLISECONDS);
    await closed;
    clearTimeout(timer);
    return endOfOutput(Buffer.concat(chunks));
  };
}

export function startScript({ command, args, cwd, environment, limitMilliseconds }: ScriptStart): ScriptProcess {
  const started = performance.now();
  const child = spawn(SHELL, [...JOIN_OUTPUT_AND_ERRORS, command, ...args], {
    cwd,
    env: environment,
    detached: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  if (child.pid !== undefined) trackGroup(child.pid);
  let timedOut = false;
  const limit = setTimeout(() => {
    timedOut = true;
    signalGroup(child.pid, 'SIGKILL');
  }, limitMilliseconds);
  const ended = new Promise<ScriptEnd>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => {
      signalGroup(child.pid, 'SIGKILL');
      if (child.pid !== undefined) forgetGroup(child.pid);
      resolve({ exitCode: timedOut ? null : code, timedOut, milliseconds: Math.round(performance.now() - started) });
    });
  }).finally(() => clearTimeout(limit));
  return { ended, output: endOf(child.stdout) };
}
