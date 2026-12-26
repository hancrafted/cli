import type { Invocation, ModuleCommands, ParsedArgv, ReportingCommand } from './argv.types.ts';
import { isAssessmentInstant } from './assessment-instant.pure.ts';
import { REPORTING_COMMANDS } from './reporting-commands.pure.ts';
import { DEFAULT_CONFIG, DEFAULT_ROOT } from './usage.pure.ts';

const PATH_COMMANDS: readonly ReportingCommand[] = ['query', 'assess'];

const VALUE_FLAGS: readonly string[] = ['--root', '--config', '--now'];

const INDEX_COMMAND = 'index';
const INDEX_FLAGS: readonly string[] = ['--root', '--config'];

const HELP_FLAG = '--help';
const BATCH_FLAG = '--batch';
const INTENTS_FLAG = '--intents';
const VALUELESS_FLAGS: readonly string[] = [HELP_FLAG, BATCH_FLAG, INTENTS_FLAG];

type Refused = Extract<ParsedArgv, { kind: 'refused' }>;

const REFUSED: Refused = { kind: 'refused', reason: '' };

function refusedFor(reason: string): Refused {
  return { kind: 'refused', reason };
}

interface Tokens {
  readonly flags: Map<string, string>;
  readonly words: readonly string[];
}

function isCommand(word: string | undefined): word is ReportingCommand {
  return REPORTING_COMMANDS.some((command) => command === word);
}

function tokensOf(argv: readonly string[]): Tokens | undefined {
  const flags = new Map<string, string>();
  const words: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) {
      words.push(token);
      continue;
    }
    const value = flagValue(token, argv[index + 1]);
    if (value === undefined || flags.has(token)) return undefined;
    flags.set(token, value);
    if (!VALUELESS_FLAGS.includes(token)) index += 1;
  }
  return { flags, words };
}

function flagValue(flag: string, next: string | undefined): string | undefined {
  if (VALUELESS_FLAGS.includes(flag)) return '';
  if (!VALUE_FLAGS.includes(flag)) return undefined;
  if (next === undefined || next.startsWith('--')) return undefined;
  return next;
}

function listed(names: readonly string[]): string {
  return names.join(', ');
}

function implementerKeys(modules: readonly ModuleCommands[], command: ReportingCommand): string[] {
  return modules.filter((module) => module.commands.includes(command)).map((module) => module.key);
}

interface Resolved {
  readonly kind: 'resolved';
  readonly command: ReportingCommand;
  readonly modules: readonly string[];
  readonly operands: readonly string[];
}

function invalidBatch(flags: Map<string, string>, command: ReportingCommand): boolean {
  return (flags.has(BATCH_FLAG) || flags.has(INTENTS_FLAG)) && command !== 'query';
}

function invalidOperandCount(flags: Map<string, string>, { command, operands }: Resolved): boolean {
  if (command === 'check') return false;
  if (command === 'query' && flags.has(BATCH_FLAG)) return operands.length === 0;
  return operands.length !== (PATH_COMMANDS.includes(command) ? 1 : 0);
}

function scoped(
  module: ModuleCommands,
  words: readonly string[],
  modules: readonly ModuleCommands[],
): Resolved | Refused {
  const [, command, ...operands] = words;
  if (command === undefined) return refusedFor(`${module.key} needs a command: ${listed(module.commands)}`);
  if (!isCommand(command)) return REFUSED;
  if (!module.commands.includes(command)) {
    const others = implementerKeys(modules, command);
    const alternatives =
      others.length === 0 ? 'no Module does' : `${listed(others)} ${others.length === 1 ? 'does' : 'do'}`;
    return refusedFor(`${module.key} does not implement ${command}; ${alternatives}`);
  }
  return { kind: 'resolved', command, modules: [module.key], operands };
}

function resolved(words: readonly string[], modules: readonly ModuleCommands[]): Resolved | Refused {
  const [first, ...rest] = words;
  if (first === undefined || isCommand(first)) {
    const command = first ?? 'check';
    const keys = implementerKeys(modules, command);
    if (keys.length === 0) return refusedFor(`no Module implements ${command}`);
    return { kind: 'resolved', command, modules: keys, operands: rest };
  }

  const module = modules.find((candidate) => candidate.key === first);
  if (module !== undefined) return scoped(module, words, modules);

  const known = listed(modules.map((candidate) => candidate.key));
  return refusedFor(
    `"${first}" is neither a command nor a Module. Commands: ${listed([...REPORTING_COMMANDS, INDEX_COMMAND])}. Modules: ${known}`,
  );
}

function conflicts(flags: Map<string, string>, resolution: Resolved): boolean {
  const { command } = resolution;
  if (invalidOperandCount(flags, resolution)) return true;

  if (PATH_COMMANDS.includes(command) && flags.has('--root')) return true;

  return (flags.has('--now') && command !== 'assess') || invalidBatch(flags, command);
}

function pathOperands(
  flags: Map<string, string>,
  { command, operands }: Resolved,
): Pick<Invocation, 'batch' | 'paths'> {
  if (flags.has(BATCH_FLAG)) return { batch: true, paths: operands };
  return command === 'check' && operands.length > 0 ? { paths: operands } : {};
}

function invocationOf(flags: Map<string, string>, { command, modules, operands }: Resolved): Invocation {
  return {
    command,
    modules,
    path: operands[0] ?? '',
    ...pathOperands(flags, { kind: 'resolved', command, modules, operands }),
    ...(flags.has(INTENTS_FLAG) ? { intents: true as const } : {}),
    root: flags.get('--root') ?? DEFAULT_ROOT,
    config: flags.get('--config') ?? DEFAULT_CONFIG,
    now: flags.get('--now') ?? '',
  };
}

function indexOf(tokens: Tokens, modules: readonly ModuleCommands[]): ParsedArgv {
  if (tokens.words.length > 1)
    return refusedFor(`${INDEX_COMMAND} takes no path: it writes every folder the config names`);
  if ([...tokens.flags.keys()].some((flag) => !INDEX_FLAGS.includes(flag))) return REFUSED;
  const invocation: Invocation = {
    command: INDEX_COMMAND,
    modules: implementerKeys(modules, 'check'),
    path: '',
    root: tokens.flags.get('--root') ?? DEFAULT_ROOT,
    config: tokens.flags.get('--config') ?? DEFAULT_CONFIG,
    now: '',
  };
  return { kind: 'parsed', invocation };
}

function helpOf(tokens: Tokens): ParsedArgv {
  if (tokens.flags.size > 1 || tokens.words.length > 0) return REFUSED;
  const invocation: Invocation = {
    command: 'help',
    modules: [],
    path: '',
    root: DEFAULT_ROOT,
    config: DEFAULT_CONFIG,
    now: '',
  };
  return { kind: 'parsed', invocation };
}

function unscopedCommand(tokens: Tokens, modules: readonly ModuleCommands[]): ParsedArgv | undefined {
  if (tokens.flags.has(HELP_FLAG)) return helpOf(tokens);
  return tokens.words[0] === INDEX_COMMAND ? indexOf(tokens, modules) : undefined;
}

export function parseArgv(argv: readonly string[], modules: readonly ModuleCommands[]): ParsedArgv {
  const tokens = tokensOf(argv);
  if (tokens === undefined) return REFUSED;
  const unscoped = unscopedCommand(tokens, modules);
  if (unscoped !== undefined) return unscoped;

  const resolution = resolved(tokens.words, modules);
  if (resolution.kind === 'refused') return resolution;
  if (conflicts(tokens.flags, resolution)) return REFUSED;

  const now = tokens.flags.get('--now');
  if (now !== undefined && !isAssessmentInstant(now)) return REFUSED;

  return { kind: 'parsed', invocation: invocationOf(tokens.flags, resolution) };
}
