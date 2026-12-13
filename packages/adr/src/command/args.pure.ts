import type { AdrArgs } from './args.types.ts';
export const USAGE =
  'usage: hancrafted adr check [--base <ref>] | adr sync [--check] [--pack <id>]... | adr packs list';

const USAGE_ARGS: AdrArgs = { kind: 'usage' };

interface Spec {
  readonly switches: readonly string[];
  readonly options: readonly string[];
}

interface Parsed {
  readonly switches: ReadonlySet<string>;
  readonly options: ReadonlyMap<string, readonly string[]>;
}

function parseFlags(tokens: readonly string[], spec: Spec): Parsed | undefined {
  const switches = new Set<string>();
  const options = new Map<string, string[]>();
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const value = tokens[index + 1];
    if (spec.switches.includes(token)) switches.add(token);
    else if (!spec.options.includes(token) || value === undefined || value.startsWith('--')) return undefined;
    else {
      options.set(token, [...(options.get(token) ?? []), value]);
      index += 1;
    }
  }
  return { switches, options };
}

function parseCheck(tokens: readonly string[]): AdrArgs {
  const parsed = parseFlags(tokens, { switches: [], options: ['--base'] });
  const bases = parsed?.options.get('--base') ?? [];
  return parsed === undefined || bases.length > 1 ? USAGE_ARGS : { kind: 'check', base: bases[0] };
}

function parseSync(tokens: readonly string[]): AdrArgs {
  const parsed = parseFlags(tokens, { switches: ['--check'], options: ['--pack'] });
  if (parsed === undefined) return USAGE_ARGS;
  return { kind: 'sync', check: parsed.switches.has('--check'), packs: parsed.options.get('--pack') ?? [] };
}

const HELP_ARGS: AdrArgs = { kind: 'help' };
const HELP_FLAGS = ['--help', '-h'];

export function parseArgs(argv: readonly string[]): AdrArgs {
  if (argv.some((token) => HELP_FLAGS.includes(token))) return HELP_ARGS;
  const [subcommand, ...rest] = argv;
  if (subcommand === 'check') return parseCheck(rest);
  if (subcommand === 'sync') return parseSync(rest);
  const listsPacks = subcommand === 'packs' && rest.length === 1 && rest[0] === 'list';
  return listsPacks ? { kind: 'packs-list' } : USAGE_ARGS;
}
