import type { RefusalLog, RefusalWatch } from './check-workshop.types.ts';
import { startCompanion } from './companion-process.impure.ts';
import { askedPathIn, logArguments, ownTagIn, refusalText, sandboxMessageIn } from './refusal-log.pure.ts';

const MOST_REFUSALS_NAMED = 20;

interface Found {
  readonly refusals: Set<string>;
  readonly questions: Map<string, string>;
  named: boolean;
  isRefusedByName: boolean;
}

function add({ refusals, questions }: Found, message: string, askedPath: string | undefined): 'question' | 'refusal' {
  const isQuestion = askedPath !== undefined && (questions.has(askedPath) || questions.size < MOST_REFUSALS_NAMED);
  if (isQuestion) questions.set(askedPath, questions.get(askedPath) ?? refusalText(message));
  else if (refusals.size < MOST_REFUSALS_NAMED) refusals.add(refusalText(message));
  return isQuestion ? 'question' : 'refusal';
}

// decision: docs/decision-records/0004-how-a-check-is-trusted.md
function note(watched: ReadonlyMap<string, Found>, message: string, ownTag: string | undefined): void {
  if (ownTag === undefined) {
    for (const found of watched.values()) add(found, message, undefined);
    return;
  }
  const found = watched.get(ownTag);
  if (found === undefined) return;
  found.named = true;
  if (add(found, message, askedPathIn(message)) === 'refusal') found.isRefusedByName = true;
}

function watchOf(watched: Map<string, Found>, tag: string): RefusalWatch {
  const found: Found = { refusals: new Set(), questions: new Map(), named: false, isRefusedByName: false };
  watched.set(tag, found);
  const askedByTheScript = (askedByUs: readonly string[]): readonly string[] =>
    [...found.questions].flatMap(([path, text]) => (askedByUs.includes(path) ? [] : [text]));
  return {
    refusals: (askedByUs) => [...found.refusals, ...askedByTheScript(askedByUs)],
    isUnclear: (askedByUs) =>
      found.refusals.size > 0 && !found.isRefusedByName && askedByTheScript(askedByUs).length === 0,
    isNamed: () => found.named,
    askedPaths: () => [...found.questions.keys()],
    stop: () => void watched.delete(tag),
  };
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
      note(watched, message, ownTagIn(message, prefix));
      for (const listener of listeners) listener(message);
    },
  });
  return {
    isReading: () => reader.isRunning(),
    complaint: () => reader.complaint(),
    close: () => reader.end(),
    follow: (listener) => void listeners.push(listener),
    watch: (tag) => watchOf(watched, tag),
  };
}
