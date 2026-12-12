export interface ExportArgs {
  readonly skill: string;
  /** A run id; absent means the latest run. */
  readonly run: string | undefined;
}

const USAGE = 'usage: npm run evals:export -- <skill> [<run id or results folder>]';
const SKILL = /^\w[\w-]*$/;
const RUN = /^(?:\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-)?([0-9a-f]{8})$/;

export function parseExportArgs(argv: readonly string[]): ExportArgs {
  const [skill, run, ...extra] = argv;
  if (skill === undefined || !SKILL.test(skill) || extra.length > 0) throw new Error(USAGE);
  if (run === undefined) return { skill, run };
  const runId = RUN.exec(run)?.[1];
  if (runId === undefined) throw new Error(USAGE);
  return { skill, run: runId };
}
