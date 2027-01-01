import { runIdFrom } from '../results-folder.pure.ts';

export interface ExportArgs {
  readonly skill: string;
  readonly run: string | undefined;
  readonly repo?: string;
}

const USAGE = 'usage: hancrafted evals export <skill> [<run id or results folder>] [--repo <dir>]';
const SKILL = /^\w[\w-]*$/;
const REPO_FLAG = '--repo';

function takeRepo(argv: readonly string[]): { repo: string | undefined; rest: string[] } {
  const at = argv.indexOf(REPO_FLAG);
  if (at === -1) return { repo: undefined, rest: [...argv] };
  const repo = argv[at + 1];
  if (repo === undefined) throw new Error(USAGE);
  return { repo, rest: [...argv.slice(0, at), ...argv.slice(at + 2)] };
}

export function parseExportArgs(argv: readonly string[]): ExportArgs {
  const { repo, rest } = takeRepo(argv);
  const [skill, run, ...extra] = rest;
  if (skill === undefined || !SKILL.test(skill) || extra.length > 0) throw new Error(USAGE);
  const location = repo === undefined ? {} : { repo };
  if (run === undefined) return { skill, run, ...location };
  const runId = runIdFrom(run);
  if (runId === undefined) throw new Error(USAGE);
  return { skill, run: runId, ...location };
}
