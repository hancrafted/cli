import type { AdrArgs, CheckOutput } from './args.types.ts';

export const USAGE =
  'usage: hancrafted adr check [--base <ref>] [--output console|json] | adr sync [--check] [--pack <id>]... | adr packs list';

export const HELP = `${USAGE}

adr check      Judge every ADR over every file with the project's own archgate (node_modules/.bin, then PATH).
               Prints a readable report; --output json prints archgate's machine format.
               --base <ref> judges an ADR only when a file in its scope changed since that ref, and then every file in its scope.
adr sync       Copy the shipped ADR packs into .archgate and link the scoped ADRs for Claude Code.
               --check reports a difference and changes nothing.
adr packs list Show each pack, whether it is required, and the ADRs in it.

Choosing packs
  The core pack is always installed. Choose optional packs (hmod, evl) by name.
  adr sync --pack <id> adds a pack and records it in harness.config.json under "adrPacks".
  Every later adr sync and adr sync --check keeps the packs adrPacks lists; remove a name from it to drop that pack.
  init --yes installs the core pack only and writes "adrPacks": []. Add a pack afterwards with adr sync --pack.
`;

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

const OUTPUTS: readonly CheckOutput[] = ['console', 'json'];

const isOutput = (value: string | undefined): value is CheckOutput => OUTPUTS.some((output) => output === value);

function outputOf(outputs: readonly string[]): CheckOutput | undefined {
  const output = outputs[0] ?? 'console';
  return outputs.length > 1 || !isOutput(output) ? undefined : output;
}

function checkOf(parsed: Parsed): AdrArgs {
  const bases = parsed.options.get('--base') ?? [];
  const output = outputOf(parsed.options.get('--output') ?? []);
  return bases.length > 1 || output === undefined ? USAGE_ARGS : { kind: 'check', base: bases[0], output };
}

function parseCheck(tokens: readonly string[]): AdrArgs {
  const parsed = parseFlags(tokens, { switches: [], options: ['--base', '--output'] });
  return parsed === undefined ? USAGE_ARGS : checkOf(parsed);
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
