import type { ExitCode } from '@hancrafted/kernel';
import type { EachAnswer, EachRun, EachTermination } from './each.types.ts';

const CANNOT_REPORT = 2;
const CORPUS_IS_WRONG = 1;
const NOTHING_WRONG = 0;
const INDENTATION = 2;

export function eachChildPath(folder: string, name: string): string {
  return `${folder.replace(/\/+$/, '')}/${name}`;
}

function worstCode(runs: readonly EachRun[]): ExitCode {
  if (runs.some((run) => run.code === CANNOT_REPORT)) return CANNOT_REPORT;
  return runs.some((run) => run.code === CORPUS_IS_WRONG) ? CORPUS_IS_WRONG : NOTHING_WRONG;
}

function answered(run: EachRun) {
  return {
    root: run.root,
    config: run.config,
    exit: run.code,
    response: run.stdout === '' ? null : (JSON.parse(run.stdout) as unknown),
  };
}

export function eachTermination(folder: string, { present, runs, ungoverned }: EachAnswer): EachTermination {
  const body = { each: folder, present, runs: runs.map(answered), ungoverned };
  return {
    stdout: `${JSON.stringify(body, null, INDENTATION)}\n`,
    stderr: runs.map((run) => run.stderr).join(''),
    code: worstCode(runs),
  };
}
