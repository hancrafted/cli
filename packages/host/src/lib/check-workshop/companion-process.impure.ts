import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import { trackChildWithoutGroup } from '../end-on-signal.impure.ts';
import type { Companion, CompanionStart } from './check-workshop.types.ts';

const LONGEST_COMPLAINT = 500;

function linesTo(onLine: (line: string) => void): (chunk: Buffer) => void {
  const decoder = new StringDecoder('utf8');
  let rest = '';
  return (chunk) => {
    const lines = (rest + decoder.write(chunk)).split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) onLine(line);
  };
}

export function startCompanion({ command, args, cwd, environment, onLine }: CompanionStart): Companion {
  const child = spawn(command, args, { cwd, env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
  trackChildWithoutGroup(child);
  let running = true;
  let complaint = '';
  child.stdout.on('data', linesTo(onLine));
  child.stderr.on('data', (chunk: Buffer) => (complaint = (complaint + chunk.toString()).slice(-LONGEST_COMPLAINT)));
  child.on('exit', () => (running = false));
  child.on('error', (error) => {
    running = false;
    complaint = error.message;
  });
  return {
    pid: child.pid,
    isRunning: () => running,
    complaint: () => complaint.trim(),
    end: () => void child.kill('SIGKILL'),
  };
}
