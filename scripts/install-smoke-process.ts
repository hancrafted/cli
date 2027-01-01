import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';

import { platformShape, withoutVariables, withToolsOnPath } from './binary-smoke-tools.ts';

const TIMEOUT_MILLISECONDS = 900_000;
const EXCERPT_CHARACTERS = 1500;
const INHERITED_PREFIXES = ['GIT_', 'HANCRAFTED_', 'NPM_'];

export interface Ran {
  code: number | null;
  output: string;
}

export interface Machine {
  home: string;
  bin: string;
  binary: string;
  environment: NodeJS.ProcessEnv;
}

export function cleanMachine(home: string, extra: Readonly<Record<string, string>>): Machine {
  const bin = join(home, '.local', 'bin');
  const inherited = INHERITED_PREFIXES.reduce(
    (environment, prefix) => withoutVariables(prefix, environment),
    process.env,
  );
  const localAppData = join(home, 'AppData', 'Local');
  mkdirSync(localAppData, { recursive: true });
  const folders = { HOME: home, USERPROFILE: home, LOCALAPPDATA: localAppData };
  const environment = { ...withToolsOnPath(bin, inherited), ...folders, ...extra };
  return { home, bin, binary: join(bin, platformShape.binaryName), environment };
}

export function withoutBin(machine: Machine): Machine {
  const name = Object.keys(machine.environment).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
  const folders = (machine.environment[name] ?? '').split(delimiter).filter((folder) => folder !== machine.bin);
  return { ...machine, environment: { ...machine.environment, [name]: folders.join(delimiter) } };
}

interface Place {
  cwd?: string;
  live?: boolean;
}

export function runOn(machine: Machine, command: readonly [string, ...string[]], place: Place = {}): Promise<Ran> {
  const [program, ...args] = command;
  const { cwd = machine.home, live = false } = place;
  return new Promise((settle) => {
    const child = spawn(program, args, {
      cwd,
      env: machine.environment,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: TIMEOUT_MILLISECONDS,
    });
    let output = '';
    const collect = (chunk: string): void => {
      output += chunk;
      if (live) process.stdout.write(chunk);
    };
    child.stdout.setEncoding('utf8').on('data', collect);
    child.stderr.setEncoding('utf8').on('data', collect);
    child.on('error', (error) => settle({ code: null, output: `${output}${error.message}` }));
    child.on('close', (code) => settle({ code, output }));
  });
}

export const describeRun = (label: string, ran: Ran): string =>
  `${label}: exit ${ran.code}: ${ran.output.trim().slice(-EXCERPT_CHARACTERS)}`;
