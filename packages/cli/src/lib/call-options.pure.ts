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

function splitOff(argv: readonly string[]): CallOptions {
  const at = argv.findIndex((token) => Object.hasOwn(OPTIONS, token));
  if (at === -1) return { argv, named: {} };
  const [before, [token, value]] = [argv.slice(0, at), argv.slice(at)];
  const { name, example } = OPTIONS[token];
  const hasNoValue = isMissing(value);
  const below = splitOff(argv.slice(at + (hasNoValue ? 1 : 2)));
  const rest = [...before, ...below.argv];
  if (hasNoValue) return { argv: rest, named: below.named, problem: `${token} needs a value, such as ${example}` };
  const twice = below.named[name] === undefined ? undefined : `${token} is given twice; keep one`;
  const problem = twice ?? below.problem;
  return { argv: rest, named: { ...below.named, [name]: value }, ...(problem === undefined ? {} : { problem }) };
}

// decision: ARCH-019 §5
export function callOptionsOf(argv: readonly string[]): CallOptions {
  const options = splitOff(argv);
  const { root, config } = options.named;
  return options.problem === undefined && root !== undefined && config === undefined
    ? { ...options, problem: ROOT_ALONE }
    : options;
}

// decision: ARCH-019 §4.1
export function answersWithoutConfig(command: string, argv: readonly string[]): boolean {
  if (command === 'evals') return HELP.includes(argv[0]);
  return argv.some((token) => HELP.includes(token)) || (command === 'markdown' && argv.join(' ') === 'assess --hook');
}
