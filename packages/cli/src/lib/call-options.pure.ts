import type { NamedPlaces } from '@hancrafted/kernel';

import type { CallOptions } from './call-options.types.ts';

interface Option {
  readonly name: keyof NamedPlaces;
  readonly example: string;
}

const OPTIONS: Readonly<Record<string, Option>> = {
  '--root': { name: 'root', example: '--root docs/ --config hancrafted.config.yaml' },
  '--config': { name: 'config', example: '--config hancrafted.config.yaml' },
};
const ROOT_ALONE = '--root needs --config, so that the call says which config applies; add --config <file>';

const HELP: readonly string[] = ['--help', '-h'];

const isMissing = (value: string | undefined): boolean => value === undefined || value === '' || value.startsWith('--');

const nameIn = (token: string): string => token.split('=', 1)[0];

function valueProblem(token: string, value: string | undefined): string | undefined {
  const option = nameIn(token);
  const { example } = OPTIONS[option];
  if (token !== option) return `${token} has its value behind a =; write it behind a space, such as ${example}`;
  return isMissing(value) ? `${token} needs a value, such as ${example}` : undefined;
}

function splitOff(argv: readonly string[]): CallOptions {
  const at = argv.findIndex((token) => Object.hasOwn(OPTIONS, nameIn(token)));
  if (at === -1) return { argv, named: {} };
  const [before, [token, value]] = [argv.slice(0, at), argv.slice(at)];
  const noValue = valueProblem(token, value);
  const below = splitOff(argv.slice(at + (noValue === undefined ? 2 : 1)));
  const rest = [...before, ...below.argv];
  if (noValue !== undefined) return { argv: rest, named: below.named, problem: noValue };
  const { name } = OPTIONS[token];
  const twice = below.named[name] === undefined ? undefined : `${token} is given twice; keep one`;
  const problem = twice ?? below.problem;
  return { argv: rest, named: { ...below.named, [name]: value }, ...(problem === undefined ? {} : { problem }) };
}

// decision: ARCH-019 §5
export function callOptionsOf(argv: readonly string[]): CallOptions {
  const options = splitOff(argv);
  const { root, config } = options.named;
  const isRootAlone = options.problem === undefined && root !== undefined && config === undefined;
  return { ...options, ...(isRootAlone ? { problem: ROOT_ALONE } : {}) };
}

const isHook = ({ argv, named, problem }: CallOptions): boolean =>
  argv.join(' ') === 'assess --hook' && Object.keys(named).length === 0 && problem === undefined;

// decision: ARCH-019 §4.1
export function answersWithoutConfig(command: string, call: CallOptions): boolean {
  if (command === 'evals') return HELP.includes(call.argv[0]);
  return call.argv.some((token) => HELP.includes(token)) || (command === 'markdown' && isHook(call));
}

// decision: ARCH-019 §5.4
export const mayCreateConfig = (command: string, { argv }: CallOptions): boolean =>
  command === 'init' && argv[0] !== 'render';

// decision: packages/verify/docs/decision-records/0001-what-a-verify-run-proves.md
export const readsConfigOfCommit = (command: string, { argv, named }: CallOptions): boolean =>
  command === 'verify' && named.config === undefined && argv.includes('--from-hook');
