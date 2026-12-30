import { spawn } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { onTestFinished } from 'vitest';
import {
  commandLine,
  git,
  isolatedEnvironment,
  runHancrafted,
  temporaryFolder,
  writeFiles,
  type Outcome,
  type Variables,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

const POLL_MILLISECONDS = 20;

export interface SharedMachine {
  readonly folder: string;
  readonly settingsFile: string;
  readonly variables: Variables;
}

export interface Hardware {
  readonly cores?: number;
  readonly idlePercent?: number;
}

function fixedHardware(cores: number, idlePercent: number): string {
  return `
import os from 'node:os';
import { syncBuiltinESMExports } from 'node:module';
let readings = 0;
const times = () => ({ user: readings * ${100 - idlePercent}, nice: 0, sys: 0, irq: 0, idle: readings * ${idlePercent} });
os.cpus = () => {
  readings += 1;
  return Array.from({ length: ${cores} }, () => ({ model: 'fixed', speed: 1, times: times() }));
};
os.availableParallelism = () => ${cores};
syncBuiltinESMExports();
`;
}

export function sharedMachine({ cores = 16, idlePercent = 100 }: Hardware = {}): SharedMachine {
  const folder = temporaryFolder();
  const hardware = join(folder, 'fixed-hardware.mjs');
  writeFileSync(hardware, fixedHardware(cores, idlePercent));
  return {
    folder,
    settingsFile: join(folder, 'config/hancrafted/config.json'),
    variables: {
      NODE_OPTIONS: `--import ${pathToFileURL(hardware).href}`,
      XDG_CONFIG_HOME: join(folder, 'config'),
      HANCRAFTED_STATE_DIRECTORY: join(folder, 'state'),
      HANCRAFTED_SLOTS: 'on',
    },
  };
}

export function writeSettings({ folder }: SharedMachine, text: string): void {
  writeFiles(folder, { 'config/hancrafted/config.json': text });
}

export function readSettings({ settingsFile }: SharedMachine): string | undefined {
  return existsSync(settingsFile) ? readFileSync(settingsFile, 'utf8') : undefined;
}

export interface Place {
  readonly cwd?: string;
  readonly env?: Variables;
}

export function runOn(machine: SharedMachine, args: readonly string[], { cwd, env }: Place = {}): Outcome {
  return runHancrafted(args, { cwd: cwd ?? temporaryFolder(), env: { ...machine.variables, ...env } });
}

export interface PoolStatus {
  readonly held: number | undefined;
  readonly capacity: number | undefined;
  readonly holding: readonly string[];
  readonly waiting: readonly string[];
}

export function poolStatus(machine: SharedMachine, place: Place = {}): PoolStatus {
  const { stdout } = runOn(machine, ['slot'], place);
  const [, held, capacity] = /(\d+) of (\d+)/.exec(stdout) ?? [];
  const [holding = '', waiting = ''] = stdout.split(/^waiting/im);
  const entries = (text: string): string[] => text.split('\n').filter((line) => /^\s+\d.*cpu/.test(line));
  return {
    held: held === undefined ? undefined : Number(held),
    capacity: capacity === undefined ? undefined : Number(capacity),
    holding: entries(holding),
    waiting: entries(waiting),
  };
}

export async function until(reached: () => boolean): Promise<void> {
  let testFinished = false;
  onTestFinished(() => void (testFinished = true));
  while (!reached()) {
    if (testFinished) throw new Error('the test finished before the awaited state was reached');
    await new Promise((resolve) => setTimeout(resolve, POLL_MILLISECONDS));
  }
}

export const untilWaiting = (machine: SharedMachine, count: number): Promise<void> =>
  until(() => poolStatus(machine).waiting.length === count);

export interface Project {
  readonly folder: string;
  readonly startedFile: string;
  readonly finishFile: string;
}

const eventsFile = (machine: SharedMachine): string => join(machine.folder, 'events');

interface HeldTests {
  readonly name: string;
  readonly last: string;
  readonly events: string;
}

function testRunner({ folder, startedFile, finishFile }: Project, { name, last, events }: HeldTests): string {
  return `#!/bin/sh
for argument in "$@"; do
  case "$argument" in --maxWorkers=*) workers="\${argument#--maxWorkers=}" ;; esac
done
echo "start ${name} $workers" >> '${events}'
echo "$HANCRAFTED_TIMEOUT_SCALE" > '${folder}/timeout-scale'
echo "$workers" > '${startedFile}.partial'
mv '${startedFile}.partial' '${startedFile}'
while kill -0 ${process.pid} 2>/dev/null && [ -d '${folder}' ] && [ ! -e '${finishFile}' ]; do sleep 0.02; done
echo "end ${name} $workers" >> '${events}'
${last}
`;
}

export function projectWithHeldTests(machine: SharedMachine, name: string, last = 'exit 0'): Project {
  const folder = temporaryFolder();
  const project = { folder, startedFile: join(folder, 'started'), finishFile: join(folder, 'finish') };
  writeFiles(folder, {
    'package.json': '{}',
    'node_modules/.bin/vitest': testRunner(project, { name, last, events: eventsFile(machine) }),
  });
  chmodSync(join(folder, 'node_modules/.bin/vitest'), 0o755);
  git(folder, 'init', '--quiet');
  return project;
}

export function letTestsFinish(...projects: readonly Project[]): void {
  for (const { finishFile } of projects) writeFileSync(finishFile, '');
}

export async function workersOnceStarted(project: Project): Promise<number> {
  await until(() => existsSync(project.startedFile));
  return Number(readFileSync(project.startedFile, 'utf8'));
}

export const timeoutScaleOf = ({ folder }: Project): number =>
  Number(readFileSync(join(folder, 'timeout-scale'), 'utf8'));

export interface TestEvent {
  readonly kind: string;
  readonly name: string;
  readonly workers: number;
}

export function testEvents(machine: SharedMachine): TestEvent[] {
  const lines = readFileSync(eventsFile(machine), 'utf8').trim().split('\n');
  return lines.map((line) => {
    const [kind = '', name = '', workers] = line.split(' ');
    return { kind, name, workers: Number(workers) };
  });
}

export const startOrder = (machine: SharedMachine): string[] =>
  testEvents(machine).flatMap(({ kind, name }) => (kind === 'start' ? [name] : []));

export interface Run {
  readonly status: Promise<number | null>;
  readonly kill: () => Promise<unknown>;
}

export interface Start {
  readonly plan: string;
  readonly env: Variables;
}

export function statusWithin(seconds: number, { status }: Run): Promise<number | null | 'still running'> {
  const limit = new Promise<'still running'>((resolve) => {
    const timer = setTimeout(() => resolve('still running'), seconds * 1_000);
    onTestFinished(() => clearTimeout(timer));
  });
  return Promise.race([status, limit]);
}

export function startVerify(machine: SharedMachine, { folder }: Project, { plan, env }: Start): Run {
  const [command, line] = commandLine('verify', plan);
  const child = spawn(command, line, {
    cwd: folder,
    env: isolatedEnvironment({ ...machine.variables, ...env }),
    detached: true,
    stdio: 'ignore',
  });
  const status = new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });
  const kill = (): Promise<unknown> => {
    if (child.pid !== undefined && child.exitCode === null && child.signalCode === null) {
      process.kill(-child.pid, 'SIGKILL');
    }
    return status;
  };
  onTestFinished(async () => {
    await kill();
  });
  return { status, kill };
}
