import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { under } from './absolute.pure.ts';
import { isRecord } from './guards.pure.ts';
import { InvalidCall } from './invalid-call.pure.ts';
import { folderName, runIdOf } from './results-folder.pure.ts';
import type { Span } from './run-rows.types.ts';

const RESULTS_DIRECTORY = 'results';
const PROMPTFOO_FILE = 'promptfoo.json';
const REPORT_FILE = 'report.md';
const TRACES_FILE = 'traces.json';

export interface RunFolder {
  readonly runId: string;
  readonly name: string;
  readonly path: AbsolutePath;
  readonly promptfoo: AbsolutePath;
  readonly report: AbsolutePath;
  readonly traces: AbsolutePath;
  writeTraces(spans: readonly Span[]): void;
  readTraces(): Span[];
}

export interface ResultsFolder {
  createRun(date: Date, runId: string): RunFolder;
  latestRun(): RunFolder;
  run(runId: string): RunFolder;
}

function runFolder(fs: Fs, root: AbsolutePath, name: string): RunFolder {
  const folder = under(root, name);
  const runId = runIdOf(name);
  const traces = under(folder, TRACES_FILE);
  return {
    runId,
    name,
    path: folder,
    promptfoo: under(folder, PROMPTFOO_FILE),
    report: under(folder, REPORT_FILE),
    traces,
    writeTraces(spans) {
      fs.write(traces, `${JSON.stringify({ runId, spans }, null, 2)}\n`);
    },
    readTraces() {
      const read = fs.read(traces);
      if (read.kind !== 'text') {
        throw new InvalidCall(`run ${runId} has no ${TRACES_FILE} (${traces}); was tracing on for that run?`);
      }
      const saved: unknown = JSON.parse(read.text);
      if (!isRecord(saved) || !Array.isArray(saved.spans)) throw new Error(`${traces} holds no spans list`);
      return saved.spans as Span[];
    },
  };
}

const runNames = (fs: Fs, root: AbsolutePath): string[] =>
  (fs.list(root) ?? [])
    .filter((entry) => entry.kind === 'directory')
    .map((entry) => entry.name)
    .sort();

export function resultsFolder(fs: Fs, skillFolder: AbsolutePath): ResultsFolder {
  const root = under(skillFolder, RESULTS_DIRECTORY);
  return {
    createRun(date, runId) {
      const name = folderName(date, runId);
      fs.makeDirectory(under(root, name), false);
      return runFolder(fs, root, name);
    },
    latestRun() {
      const finished = runNames(fs, root).filter(
        (name) => fs.kindOf(under(root, name, PROMPTFOO_FILE), true) === 'file',
      );
      const latest = finished.at(-1);
      if (latest === undefined) {
        throw new InvalidCall(`no runs in ${root} that hold ${PROMPTFOO_FILE}; run \`hancrafted evals <skill>\` first`);
      }
      return runFolder(fs, root, latest);
    },
    run(runId) {
      const name = runNames(fs, root).find((candidate) => runIdOf(candidate) === runId);
      if (name === undefined) throw new InvalidCall(`no results folder for run ${runId} in ${root}`);
      return runFolder(fs, root, name);
    },
  };
}
