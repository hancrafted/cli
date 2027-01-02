export const PROMPTFOO_OPTIONS = [
  '--filter-metadata',
  '--filter-providers',
  '--filter-pattern',
  '--filter-first-n',
  '--filter-failing',
  '--repeat',
  '--max-concurrency',
] as const;

export type PromptfooOption = (typeof PROMPTFOO_OPTIONS)[number];

type PromptfooSetting = readonly [PromptfooOption, string];

export const REPEATABLE_OPTION: PromptfooOption = '--filter-metadata';

export const PROMPTFOO_OPTIONS_TEXT = `${PROMPTFOO_OPTIONS.slice(0, -1).join(', ')} and ${PROMPTFOO_OPTIONS.at(-1)}`;

export interface Args {
  readonly skill: string;
  readonly ref: string;
  readonly regrade: boolean;
  readonly traceContent: boolean;
  readonly repo?: string;
  readonly promptfooOptions: readonly PromptfooSetting[];
}

export const USAGE =
  'usage: hancrafted evals <skill> [--ref <git ref>] [--regrade] [--trace-content] [--repo <dir>] [promptfoo option]';

const isSkillName = (value: string | undefined): value is string => value !== undefined && /^\w[\w-]*$/.test(value);

interface Taken {
  readonly values: string[];
  readonly rest: string[];
}

function valueOf(
  flag: string,
  argument: string,
  next: string | undefined,
): { value: string; consumed: number } | undefined {
  if (argument.startsWith(`${flag}=`)) return { value: argument.slice(flag.length + 1), consumed: 0 };
  if (argument !== flag) return undefined;
  if (next === undefined) throw new Error(`${flag} needs a value. ${USAGE}`);
  return { value: next, consumed: 1 };
}

function takeFlag(argv: readonly string[], flag: string): Taken {
  const taken: Taken = { values: [], rest: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? '';
    const found = valueOf(flag, argument, argv[index + 1]);
    if (found === undefined) taken.rest.push(argument);
    else {
      taken.values.push(found.value);
      index += found.consumed;
    }
  }
  return taken;
}

function single(taken: Taken, flag: string, hint: string): string | undefined {
  if (taken.values.length > 1) throw new Error(`${flag} takes one ${hint}`);
  return taken.values[0];
}

const nameOf = (word: string): string => word.split('=', 1)[0] ?? word;

const isPromptfooOption = (name: string): name is PromptfooOption =>
  PROMPTFOO_OPTIONS.some((allowed) => allowed === name);

function promptfooValueOf(
  name: PromptfooOption,
  word: string,
  next: string | undefined,
): { value: string; consumed: number } {
  const found = valueOf(name, word, next?.startsWith('--') ? undefined : next);
  if (found === undefined || found.value === '') throw new Error(`${name} needs a value. ${USAGE}`);
  return found;
}

const refusalOf = (word: string): string =>
  `hancrafted evals refuses '${word}'. promptfoo gets only ${PROMPTFOO_OPTIONS_TEXT}; put a lasting setting into the promptfooconfig.yaml of the suite`;

const isGivenTwice = (name: PromptfooOption, options: readonly PromptfooSetting[]): boolean =>
  name !== REPEATABLE_OPTION && options.some(([given]) => given === name);

function promptfooOptionsOf(words: readonly string[]): readonly PromptfooSetting[] {
  const options: PromptfooSetting[] = [];
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? '';
    const name = nameOf(word);
    if (!isPromptfooOption(name)) throw new Error(refusalOf(word));
    if (isGivenTwice(name, options)) throw new Error(`${name} is given twice; keep one`);
    const { value, consumed } = promptfooValueOf(name, word, words[index + 1]);
    options.push([name, value]);
    index += consumed;
  }
  return options;
}

export function parseArgs(argv: readonly string[]): Args {
  const [skill, ...others] = argv;
  if (!isSkillName(skill)) throw new Error(USAGE);
  const refs = takeFlag(others, '--ref');
  const repos = takeFlag(refs.rest, '--repo');
  const { rest } = repos;
  const repo = single(repos, '--repo', 'folder');
  const regrade = rest.includes('--regrade');
  const traceContent = rest.includes('--trace-content');
  if (regrade && traceContent) throw new Error('--trace-content has no effect with --regrade, which calls no CLI');
  return {
    skill,
    ref: single(refs, '--ref', 'ref; run twice to compare refs') ?? 'HEAD',
    regrade,
    traceContent,
    ...(repo === undefined ? {} : { repo }),
    promptfooOptions: promptfooOptionsOf(rest.filter((word) => word !== '--regrade' && word !== '--trace-content')),
  };
}
