import path from 'node:path';

export interface Args {
  readonly skill: string;
  readonly ref: string;
  /** Everything but the skill and --ref goes to promptfoo as published. */
  readonly passthrough: readonly string[];
}

const USAGE = 'usage: npm run evals -- <skill> [--ref <git ref>] [promptfoo eval options]';

const isSkillName = (value: string | undefined): value is string => value !== undefined && /^\w[\w-]*$/.test(value);

/** Takes `--ref <ref>` or `--ref=<ref>` out of the arguments; the rest stay in order. */
function takeRef(argv: readonly string[]): { ref: string; rest: string[] } {
  const rest: string[] = [];
  let ref = 'HEAD';
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? '';
    if (argument === '--ref') {
      const value = argv[(index += 1)];
      if (value === undefined) throw new Error(`--ref needs a git ref. ${USAGE}`);
      ref = value;
    } else if (argument.startsWith('--ref=')) ref = argument.slice('--ref='.length);
    else rest.push(argument);
  }
  return { ref, rest };
}

export function parseArgs(argv: readonly string[]): Args {
  const [skill, ...others] = argv;
  if (!isSkillName(skill)) throw new Error(USAGE);
  const { ref, rest } = takeRef(others);
  return { skill, ref, passthrough: rest };
}

/** `results/<timestamp>-<run id>/`, the timestamp safe in a file name. */
export const resultsFolder = (skillFolder: string, date: Date, runId: string): string =>
  path.join(skillFolder, 'results', `${date.toISOString().slice(0, 19).replaceAll(':', '-')}Z-${runId}`);
