import { existsSync, readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isRecord } from '../guards.pure.ts';
import type { Span, TraceStore } from '../trace-store.ts';

const TRACES_FILE = 'traces.json';

/** Run folders are `<timestamp>-<run id>`, so a plain sort puts the latest last. */
const runFolders = (resultsRoot: string): string[] =>
  existsSync(resultsRoot)
    ? readdirSync(resultsRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];

const runIdOf = (folder: string): string => folder.slice(folder.lastIndexOf('-') + 1);

export function latestRunId(resultsRoot: string): string {
  const latest = runFolders(resultsRoot).at(-1);
  if (latest === undefined) throw new Error(`no runs in ${resultsRoot}`);
  return runIdOf(latest);
}

function runFolder(resultsRoot: string, runId: string): string {
  const folder = runFolders(resultsRoot).find((name) => runIdOf(name) === runId);
  if (folder === undefined) throw new Error(`no results folder for run ${runId} in ${resultsRoot}`);
  return path.join(resultsRoot, folder);
}

/** `traces.json` in each run's folder under a skill's `results/`. It carries prompts and user emails, so `results/` stays git-ignored. */
export function fileTraceStore(resultsRoot: string): TraceStore {
  return {
    async store(runId, spans) {
      const file = path.join(runFolder(resultsRoot, runId), TRACES_FILE);
      await writeFile(file, `${JSON.stringify({ runId, spans }, null, 2)}\n`);
    },
    async read(runId) {
      const file = path.join(runFolder(resultsRoot, runId), TRACES_FILE);
      if (!existsSync(file)) {
        throw new Error(`run ${runId} has no ${TRACES_FILE} (${file}); was tracing on for that run?`);
      }
      const saved: unknown = JSON.parse(await readFile(file, 'utf8'));
      if (!isRecord(saved) || !Array.isArray(saved.spans)) throw new Error(`${file} holds no spans list`);
      return saved.spans as Span[];
    },
  };
}
