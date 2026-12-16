import type { ForceSpec, UpdateArgs } from './args.types.ts';
import { relPath } from './locator.pure.ts';

export const UPDATE_USAGE =
  'usage: hancrafted update [--check] [--adopt] [--force[=<path>[,<path>...]]] [--keep=<path>[,<path>...]]';

const usage = (message: string): UpdateArgs => ({ kind: 'usage', message });

export function pathsOf(list: string): string[] | undefined {
  const paths = list.split(',').map((path) => path.replace(/^\.\//, '').replace(/\/$/, ''));
  try {
    return paths.map((path) => relPath(path));
  } catch {
    return undefined;
  }
}

interface Collected {
  check: boolean;
  adopt: boolean;
  force: ForceSpec;
  keep: string[];
  problem?: string;
}

const MIXED_FORCE = 'a bare --force and --force=<path> cannot be given together';

const SWITCHES: Readonly<Record<string, Partial<Collected>>> = {
  '--check': { check: true },
  '--adopt': { adopt: true },
};

function forced(collected: Collected, next: ForceSpec): Collected {
  const before = collected.force;
  if (before.kind !== 'off' && before.kind !== next.kind) return { ...collected, problem: MIXED_FORCE };
  if (before.kind === 'named' && next.kind === 'named') {
    return { ...collected, force: { kind: 'named', paths: [...before.paths, ...next.paths] } };
  }
  return { ...collected, force: next };
}

function collect(collected: Collected, arg: string): Collected {
  if (Object.hasOwn(SWITCHES, arg)) return { ...collected, ...SWITCHES[arg] };
  if (arg === '--force') return forced(collected, { kind: 'all' });
  const [flag, list] = [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)];
  const paths = arg.includes('=') ? pathsOf(list) : undefined;
  if (paths === undefined) return { ...collected, problem: `${arg} is not a flag update takes` };
  if (flag === '--force') return forced(collected, { kind: 'named', paths });
  if (flag === '--keep') return { ...collected, keep: [...collected.keep, ...paths] };
  return { ...collected, problem: `${arg} is not a flag update takes` };
}

function checkProblem({ check, adopt, force, keep }: Collected): string | undefined {
  if (!check) return undefined;
  if (adopt)
    return '--adopt takes no --check: a bare --adopt already writes nothing, and --keep or --force make it a write run';
  return force.kind !== 'off' || keep.length > 0
    ? '--check writes nothing, so it takes neither --force nor --keep'
    : undefined;
}

function validated(collected: Collected): UpdateArgs {
  const { check, adopt, force, keep, problem } = collected;
  const refused = problem ?? checkProblem(collected);
  if (refused !== undefined) return usage(refused);
  const both = force.kind === 'named' ? keep.filter((path) => force.paths.includes(path)) : [];
  if (both.length > 0) return usage(`--keep and --force both name ${both.join(', ')}`);
  return { kind: 'update', check, adopt, force, keep };
}

export function parseUpdateArgs(argv: readonly string[]): UpdateArgs {
  if (argv.some((arg) => arg === '--help' || arg === '-h')) return { kind: 'help' };
  return validated(argv.reduce(collect, { check: false, adopt: false, force: { kind: 'off' }, keep: [] } as Collected));
}
