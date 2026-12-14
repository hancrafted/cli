import { runIdFrom } from '../results-folder.pure.ts';

export interface ExportArgs {
  readonly skill: string;
  readonly run: string | undefined;
}

const USAGE = 'usage: npm run evals:export -- <skill> [<run id or results folder>]';
const SKILL = /^\w[\w-]*$/;

export function parseExportArgs(argv: readonly string[]): ExportArgs {
  const [skill, run, ...extra] = argv;
  if (skill === undefined || !SKILL.test(skill) || extra.length > 0) throw new Error(USAGE);
  if (run === undefined) return { skill, run };
  const runId = runIdFrom(run);
  if (runId === undefined) throw new Error(USAGE);
  return { skill, run: runId };
}
