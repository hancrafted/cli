import path from 'node:path';

export interface Args {
  readonly skill: string;
  readonly ref: string;
  /** Re-score the last run's stored outputs with the graders as they are now; no CLI is called. */
  readonly regrade: boolean;
  /** Everything but the skill, --ref and --regrade goes to promptfoo as published. */
  readonly passthrough: readonly string[];
}

const USAGE = 'usage: npm run evals -- <skill> [--ref <git ref>] [--regrade] [promptfoo eval options]';

const isSkillName = (value: string | undefined): value is string => value !== undefined && /^\w[\w-]*$/.test(value);

const REF_FLAG = '--ref';

/** The ref a `--ref <ref>` or `--ref=<ref>` argument carries, or undefined for any other argument; `next` is the argument after it. */
function refOf(argument: string, next: string | undefined): { ref: string; consumed: number } | undefined {
  if (argument.startsWith(`${REF_FLAG}=`)) return { ref: argument.slice(REF_FLAG.length + 1), consumed: 0 };
  if (argument !== REF_FLAG) return undefined;
  if (next === undefined) throw new Error(`--ref needs a git ref. ${USAGE}`);
  return { ref: next, consumed: 1 };
}

/** Takes `--ref <ref>` or `--ref=<ref>` out of the arguments, once; the rest stay in order. */
function takeRef(argv: readonly string[]): { ref: string; rest: string[] } {
  const rest: string[] = [];
  const refs: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? '';
    const found = refOf(argument, argv[index + 1]);
    if (found === undefined) rest.push(argument);
    else {
      refs.push(found.ref);
      index += found.consumed;
    }
  }
  if (refs.length > 1) throw new Error('--ref takes one ref; run twice to compare refs');
  return { ref: refs[0] ?? 'HEAD', rest };
}

export function parseArgs(argv: readonly string[]): Args {
  const [skill, ...others] = argv;
  if (!isSkillName(skill)) throw new Error(USAGE);
  const { ref, rest } = takeRef(others);
  return { skill, ref, regrade: rest.includes('--regrade'), passthrough: rest.filter((a) => a !== '--regrade') };
}

/** `results/<timestamp>-<run id>/`, the timestamp safe in a file name. */
export const resultsFolder = (skillFolder: string, date: Date, runId: string): string =>
  path.join(skillFolder, 'results', `${date.toISOString().slice(0, 19).replaceAll(':', '-')}Z-${runId}`);
