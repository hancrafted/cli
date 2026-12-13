import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isRecord } from './guards.pure.ts';
import type { Span } from './run-rows.types.ts';

const RESULTS_DIRECTORY = 'results';
const PROMPTFOO_FILE = 'promptfoo.json';
const REPORT_FILE = 'report.md';
const TRACES_FILE = 'traces.json';
const RUN_REFERENCE = /^(?:\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-)?([0-9a-f]{8})$/;

export interface RunFolder {
  readonly runId: string;
  readonly name: string;
  readonly path: string;
  readonly promptfoo: string;
  readonly report: string;
  readonly traces: string;
  writeTraces(spans: readonly Span[]): void;
  readTraces(): Span[];
}

export interface ResultsFolder {
  createRun(date: Date, runId: string): RunFolder;
  latestRun(): RunFolder;
  run(runId: string): RunFolder;
}

export const runIdFrom = (reference: string): string | undefined => RUN_REFERENCE.exec(reference)?.[1];

const runIdOf = (name: string): string => name.slice(name.lastIndexOf('-') + 1);

const folderName = (date: Date, runId: string): string =>
  `${date.toISOString().slice(0, 19).replaceAll(':', '-')}Z-${runId}`;

function runFolder(root: string, name: string): RunFolder {
  const folder = path.join(root, name);
  const runId = runIdOf(name);
  const traces = path.join(folder, TRACES_FILE);
  return {
    runId,
    name,
    path: folder,
    promptfoo: path.join(folder, PROMPTFOO_FILE),
    report: path.join(folder, REPORT_FILE),
    traces,
    writeTraces(spans) {
      writeFileSync(traces, `${JSON.stringify({ runId, spans }, null, 2)}\n`);
    },
    readTraces() {
      if (!existsSync(traces)) {
        throw new Error(`run ${runId} has no ${TRACES_FILE} (${traces}); was tracing on for that run?`);
      }
      const saved: unknown = JSON.parse(readFileSync(traces, 'utf8'));
      if (!isRecord(saved) || !Array.isArray(saved.spans)) throw new Error(`${traces} holds no spans list`);
      return saved.spans as Span[];
    },
  };
}

const runNames = (root: string): string[] =>
  existsSync(root)
    ? readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];

export function resultsFolder(skillFolder: string): ResultsFolder {
  const root = path.join(skillFolder, RESULTS_DIRECTORY);
  return {
    createRun(date, runId) {
      const name = folderName(date, runId);
      mkdirSync(path.join(root, name), { recursive: true });
      return runFolder(root, name);
    },
    latestRun() {
      const finished = runNames(root).filter((name) => existsSync(path.join(root, name, PROMPTFOO_FILE)));
      const latest = finished.at(-1);
      if (latest === undefined) {
        throw new Error(`no runs in ${root} that hold ${PROMPTFOO_FILE}; run \`npm run evals -- <skill>\` first`);
      }
      return runFolder(root, latest);
    },
    run(runId) {
      const name = runNames(root).find((candidate) => runIdOf(candidate) === runId);
      if (name === undefined) throw new Error(`no results folder for run ${runId} in ${root}`);
      return runFolder(root, name);
    },
  };
}
