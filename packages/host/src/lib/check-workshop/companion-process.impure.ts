import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { trackChildWithoutGroup } from '../end-on-signal.impure.ts';
import type { Companion, CompanionStart } from './check-workshop.types.ts';

const LONGEST_COMPLAINT = 500;

export function startCompanion({ command, args, cwd, environment, onLine }: CompanionStart): Companion {
  const child = spawn(command, args, { cwd, env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
  trackChildWithoutGroup(child);
  let running = true;
  let complaint = '';
  createInterface({ input: child.stdout }).on('line', onLine);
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
