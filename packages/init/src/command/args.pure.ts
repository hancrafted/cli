import type { IntegrationId } from '../plan/plan.types.ts';
import { registry } from '../plan/registry.pure.ts';
import { pathsOf } from '../update/args.pure.ts';
import type { InitArgs } from './args.types.ts';

export const USAGE =
  'usage: hancrafted init [--yes] [--dry-run | --check] [--integrations=<id>[,<id>...]] [--keep=<path>[,<path>...]] | init render <out-dir> [--packs <pack>[,<pack>...]]';

const USAGE_ARGS: InitArgs = { kind: 'usage' };

const SWITCHES = ['--yes', '--dry-run', '--check'];

const HELP = ['--help', '-h'];

const KNOWN_IDS: readonly string[] = registry.map(({ id }) => id);

type Init = Extract<InitArgs, { kind: 'init' }>;

function valueOf(argv: readonly string[], flag: string): string[] {
  return argv.filter((arg) => arg.startsWith(`${flag}=`)).map((arg) => arg.slice(flag.length + 1));
}

function integrationsOf(argv: readonly string[]): IntegrationId[] | undefined | 'invalid' {
  const lists = valueOf(argv, '--integrations');
  if (lists.length === 0) return undefined;
  const ids = lists.flatMap((list) => list.split(','));
  return ids.every((id) => KNOWN_IDS.includes(id)) ? (ids as IntegrationId[]) : 'invalid';
}

function keepOf(argv: readonly string[]): string[] | 'invalid' {
  const paths = valueOf(argv, '--keep').map(pathsOf);
  return paths.some((list) => list === undefined) ? 'invalid' : paths.flatMap((list) => list ?? []);
}

const isFlag = (arg: string): boolean =>
  SWITCHES.includes(arg) || arg.startsWith('--integrations=') || arg.startsWith('--keep=');

function initOf(argv: readonly string[]): InitArgs {
  const integrations = integrationsOf(argv);
  const keep = keepOf(argv);
  const check = argv.includes('--check');
  if (integrations === 'invalid' || keep === 'invalid') return USAGE_ARGS;
  if (check && argv.includes('--dry-run')) return USAGE_ARGS;
  const init: Init = { kind: 'init', yes: argv.includes('--yes'), dryRun: argv.includes('--dry-run'), check, keep };
  return integrations === undefined ? init : { ...init, integrations };
}

export function parseArgs(argv: readonly string[]): InitArgs {
  const [first, ...rest] = argv;
  if (argv.some((arg) => HELP.includes(arg))) return { kind: 'help' };
  if (first === 'render') return { kind: 'render', rest };
  return argv.every(isFlag) ? initOf(argv) : USAGE_ARGS;
}
