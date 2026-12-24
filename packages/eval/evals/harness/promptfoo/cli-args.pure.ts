export interface Args {
  readonly skill: string;
  readonly ref: string;
  readonly regrade: boolean;
  readonly traceContent: boolean;
  readonly repo?: string;
  readonly variant?: string;
  readonly passthrough: readonly string[];
}

export const USAGE =
  'usage: hancrafted eval <skill> [--variant <name>] [--ref <git ref>] [--regrade] [--trace-content] [--repo <dir>] [-- promptfoo eval options]';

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

function withoutSeparator(rest: readonly string[]): string[] {
  const at = rest.indexOf('--');
  return at === -1 ? [...rest] : [...rest.slice(0, at), ...rest.slice(at + 1)];
}

interface Flags {
  readonly regrade: boolean;
  readonly traceContent: boolean;
  readonly variant: string | undefined;
}

function refuseWithRegrade({ regrade, traceContent, variant }: Flags): void {
  if (!regrade) return;
  if (traceContent) throw new Error('--trace-content has no effect with --regrade, which calls no CLI');
  if (variant !== undefined) {
    throw new Error('--variant has no effect with --regrade, which grades under the variant the last run had');
  }
}

export function parseArgs(argv: readonly string[]): Args {
  const [skill, ...others] = argv;
  if (!isSkillName(skill)) throw new Error(USAGE);
  const refs = takeFlag(others, '--ref');
  const repos = takeFlag(refs.rest, '--repo');
  const variants = takeFlag(repos.rest, '--variant');
  const rest = withoutSeparator(variants.rest);
  const repo = single(repos, '--repo', 'folder');
  const variant = single(variants, '--variant', 'variant name');
  const regrade = rest.includes('--regrade');
  const traceContent = rest.includes('--trace-content');
  refuseWithRegrade({ regrade, traceContent, variant });
  return {
    skill,
    ref: single(refs, '--ref', 'ref; run twice to compare refs') ?? 'HEAD',
    regrade,
    traceContent,
    ...(repo === undefined ? {} : { repo }),
    ...(variant === undefined ? {} : { variant }),
    passthrough: rest.filter((argument) => argument !== '--regrade' && argument !== '--trace-content'),
  };
}
