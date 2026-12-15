import type { ForceSpec, UpdateArgs } from './args.types.ts';
import { relPath } from './locator.pure.ts';

export const UPDATE_USAGE =
  'usage: hancrafted update [--check] [--force[=<path>[,<path>...]]] [--keep=<path>[,<path>...]]';

const usage = (message: string): UpdateArgs => ({ kind: 'usage', message });

function pathsOf(list: string): string[] | undefined {
  const paths = list.split(',').map((path) => path.replace(/^\.\//, '').replace(/\/$/, ''));
  try {
    return paths.map((path) => relPath(path));
  } catch {
    return undefined;
  }
}

interface Collected {
  check: boolean;
  force: ForceSpec;
  keep: string[];
  problem?: string;
}

const MIXED_FORCE = 'a bare --force and --force=<path> cannot be given together';

function forced(collected: Collected, next: ForceSpec): Collected {
  const before = collected.force;
  if (before.kind !== 'off' && before.kind !== next.kind) return { ...collected, problem: MIXED_FORCE };
  if (before.kind === 'named' && next.kind === 'named') {
    return { ...collected, force: { kind: 'named', paths: [...before.paths, ...next.paths] } };
  }
  return { ...collected, force: next };
}

function collect(collected: Collected, arg: string): Collected {
  if (arg === '--check') return { ...collected, check: true };
  if (arg === '--force') return forced(collected, { kind: 'all' });
  const [flag, list] = [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)];
  const paths = arg.includes('=') ? pathsOf(list) : undefined;
  if (paths === undefined) return { ...collected, problem: `${arg} is not a flag update takes` };
  if (flag === '--force') return forced(collected, { kind: 'named', paths });
  if (flag === '--keep') return { ...collected, keep: [...collected.keep, ...paths] };
  return { ...collected, problem: `${arg} is not a flag update takes` };
}

function validated({ check, force, keep, problem }: Collected): UpdateArgs {
  if (problem !== undefined) return usage(problem);
  if (check && (force.kind !== 'off' || keep.length > 0)) {
    return usage('--check writes nothing, so it takes neither --force nor --keep');
  }
  const both = force.kind === 'named' ? keep.filter((path) => force.paths.includes(path)) : [];
  if (both.length > 0) return usage(`--keep and --force both name ${both.join(', ')}`);
  return { kind: 'update', check, force, keep };
}

export function parseUpdateArgs(argv: readonly string[]): UpdateArgs {
  if (argv.some((arg) => arg === '--help' || arg === '-h')) return { kind: 'help' };
  return validated(argv.reduce(collect, { check: false, force: { kind: 'off' }, keep: [] } as Collected));
}
