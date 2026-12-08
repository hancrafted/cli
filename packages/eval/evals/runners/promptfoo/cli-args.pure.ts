import { parseArgs } from 'node:util';
import { CLIS, isCli, type Cli } from '../../core/types.ts';

export interface CliOptions {
  readonly command: 'run' | 'view';
  readonly suites: string[];
  readonly cases: string[];
  readonly clis: Cli[];
  readonly refs: string[];
  readonly runs: number;
  readonly concurrency: number;
  readonly root: string | undefined;
  readonly trace: boolean;
  readonly dryRun: boolean;
}

function requireClis(names: readonly string[]): Cli[] {
  const unknown = names.find((name) => !isCli(name));
  if (unknown !== undefined) throw new Error(`no adapter for CLI "${unknown}"; CLIs: ${CLIS.join(', ')}`);
  return names.filter(isCli);
}

function requirePositive(flag: string, text: string): number {
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${flag} needs a positive whole number, got "${text}"`);
  return value;
}

function requireCommand(name: string | undefined): 'run' | 'view' {
  const command = name ?? 'run';
  if (command !== 'run' && command !== 'view') throw new Error(`unknown command "${command}"; commands: run, view`);
  return command;
}

export function parseCli(argv: readonly string[]): CliOptions {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      suite: { type: 'string', multiple: true, default: [] },
      case: { type: 'string', multiple: true, default: [] },
      cli: { type: 'string', multiple: true, default: [...CLIS] },
      ref: { type: 'string', multiple: true, default: ['HEAD'] },
      runs: { type: 'string', default: '3' },
      concurrency: { type: 'string', default: '1' },
      root: { type: 'string' },
      'no-trace': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
    },
  });
  return {
    command: requireCommand(positionals[0]),
    suites: values.suite,
    cases: values.case,
    clis: requireClis(values.cli),
    refs: values.ref,
    runs: requirePositive('--runs', values.runs),
    concurrency: requirePositive('--concurrency', values.concurrency),
    root: values.root,
    trace: !values['no-trace'],
    dryRun: values['dry-run'],
  };
}
