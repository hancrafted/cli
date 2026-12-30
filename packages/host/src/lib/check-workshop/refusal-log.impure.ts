import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { RefusalLog } from './check-workshop.types.ts';
import { isCut, logArguments, refusalText, sandboxMessageIn } from './refusal-log.pure.ts';

const MOST_REFUSALS_NAMED = 20;

const LONGEST_COMPLAINT = 500;

interface Found {
  readonly refusals: Set<string>;
  named: boolean;
}

function note(watched: ReadonlyMap<string, Found>, message: string): void {
  for (const [tag, found] of watched) {
    const named = message.includes(tag);
    if (!named && !isCut(message)) continue;
    found.named ||= named;
    if (found.refusals.size < MOST_REFUSALS_NAMED) found.refusals.add(refusalText(message));
  }
}

export function openRefusalLog(program: string, prefix: string): RefusalLog {
  const watched = new Map<string, Found>();
  const child = spawn(program, logArguments(prefix), { stdio: ['ignore', 'pipe', 'pipe'], env: {} });
  let reading = true;
  let complaint = '';
  createInterface({ input: child.stdout }).on('line', (line) => {
    const message = sandboxMessageIn(line);
    if (message !== undefined) note(watched, message);
  });
  child.stderr.on('data', (chunk: Buffer) => (complaint = (complaint + chunk.toString()).slice(-LONGEST_COMPLAINT)));
  child.on('exit', () => (reading = false));
  child.on('error', (error) => {
    reading = false;
    complaint = error.message;
  });
  return {
    isReading: () => reading,
    complaint: () => complaint.trim(),
    watch(tag) {
      const found: Found = { refusals: new Set(), named: false };
      watched.set(tag, found);
      return {
        refusals: () => [...found.refusals],
        isNamed: () => found.named,
        stop: () => void watched.delete(tag),
      };
    },
    close: () => void child.kill(),
  };
}
