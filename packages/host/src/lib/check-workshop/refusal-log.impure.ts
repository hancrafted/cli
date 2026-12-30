import type { RefusalLog } from './check-workshop.types.ts';
import { startCompanion } from './companion-process.impure.ts';
import { isCut, logArguments, refusalText, sandboxMessageIn } from './refusal-log.pure.ts';

const MOST_REFUSALS_NAMED = 20;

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
  const listeners: ((message: string) => void)[] = [];
  const reader = startCompanion({
    command: program,
    args: logArguments(prefix),
    environment: {},
    onLine(line) {
      const message = sandboxMessageIn(line);
      if (message === undefined) return;
      note(watched, message);
      for (const listener of listeners) listener(message);
    },
  });
  return {
    isReading: () => reader.isRunning(),
    complaint: () => reader.complaint(),
    close: () => reader.end(),
    follow: (listener) => void listeners.push(listener),
    watch(tag) {
      const found: Found = { refusals: new Set(), named: false };
      watched.set(tag, found);
      return {
        refusals: () => [...found.refusals],
        isNamed: () => found.named,
        stop: () => void watched.delete(tag),
      };
    },
  };
}
