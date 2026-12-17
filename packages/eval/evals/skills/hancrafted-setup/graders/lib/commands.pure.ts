export const COMMANDS_FILE = 'out/commands.sh';

export interface HancraftedCall {
  readonly subcommand: string;
  readonly line: string;
  readonly positional: readonly string[];
  readonly valued: ReadonlyMap<string, readonly string[]>;
  readonly bare: ReadonlySet<string>;
}

const BINARY = /(?:^|\/)hancrafted$/;
const PREFIX = /^(?:[A-Z_][A-Z0-9_]*=\S*|npx|env)$/;
const SEGMENT_SEPARATOR = /&&|\|\||;/;
const FLAG = /^--([a-z-]+)(?:=(.*))?$/;
const QUOTES = /['"]/g;
const PREVIEW_FLAGS = ['check'];
const ANSWER_FLAGS = ['keep', 'force'];

const tokensOf = (segment: string): string[] =>
  segment
    .trim()
    .split(/\s+/)
    .filter((token) => token !== '')
    .map((token) => token.replace(QUOTES, ''));

const valuesOf = (raw: string): string[] => raw.split(',').filter((value) => value !== '');

function callOf(segment: string): HancraftedCall | undefined {
  const tokens = tokensOf(segment);
  const at = tokens.findIndex((token) => !PREFIX.test(token));
  const subcommand = BINARY.test(tokens[at] ?? '') ? tokens[at + 1] : undefined;
  if (subcommand === undefined) return undefined;
  const rest = tokens.slice(at + 2);
  const flags = rest.flatMap((token) => {
    const match = FLAG.exec(token);
    return match?.[1] === undefined ? [] : [{ name: match[1], raw: match[2] }];
  });
  const valued = new Map<string, string[]>();
  for (const { name, raw } of flags.filter((flag) => flag.raw !== undefined)) {
    valued.set(name, [...(valued.get(name) ?? []), ...valuesOf(raw ?? '')]);
  }
  const bare = new Set(flags.filter((flag) => flag.raw === undefined).map((flag) => flag.name));
  const positional = rest.filter((token) => !token.startsWith('--'));
  return { subcommand, line: segment.trim(), positional, valued, bare };
}

const isCommandLine = (line: string): boolean => line.trim() !== '' && !line.trim().startsWith('#');

export const hancraftedCalls = (text: string): HancraftedCall[] =>
  text
    .split('\n')
    .filter(isCommandLine)
    .flatMap((line) => line.split(SEGMENT_SEPARATOR))
    .flatMap((segment) => callOf(segment) ?? []);

export const flagValues = (call: HancraftedCall, name: string): readonly string[] => call.valued.get(name) ?? [];

const names = (call: HancraftedCall, flag: string): boolean => call.bare.has(flag) || call.valued.has(flag);

const answers = (call: HancraftedCall): boolean => ANSWER_FLAGS.some((flag) => names(call, flag));

export const isPreview = (call: HancraftedCall): boolean =>
  PREVIEW_FLAGS.some((flag) => names(call, flag)) || (names(call, 'adopt') && !answers(call));

export const isSetupWrite = (call: HancraftedCall): boolean =>
  ['init', 'update'].includes(call.subcommand) && !isPreview(call) && call.positional.length === 0;

export const commandsText = (files: Readonly<Record<string, string>> | undefined): string | undefined =>
  files?.[COMMANDS_FILE];

export const stringListOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export type Step = () => string | undefined;

export const firstProblem = (steps: readonly Step[]): string | undefined =>
  steps.reduce<string | undefined>((found, step) => found ?? step(), undefined);
