import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { nodePorts } from '../node-ports.impure.ts';
import { madeUpRepository, temporaryFolder } from '../testing/made-up-repository.impure.ts';

const onMac = process.platform === 'darwin';

const { proc, clock, machine } = nodePorts();

const PORTS = fileURLToPath(new URL('../node-ports.impure.ts', import.meta.url));

const WORKSHOP = fileURLToPath(new URL('check-workshop.impure.ts', import.meta.url));

const LEAVES_A_CHILD = (mark: string): string => `perl -MPOSIX -e '
  exit if fork; setsid; exit if fork; chdir "/";
  open(my $f, ">", $ARGV[0]); close $f;
  close STDIN; close STDOUT; close STDERR;
  sleep 97;
' "$PWD/started" ${mark}
sleep 97`;

const callerOf = (repository: string, commands: readonly string[], script: string): string => `
import { nodePorts } from ${JSON.stringify(PORTS)};
import { hostCheckWorkshop } from ${JSON.stringify(WORKSHOP)};
const place = { repository: ${JSON.stringify(repository)}, commit: 'HEAD' };
const prepared = await hostCheckWorkshop(nodePorts()).prepare(place, ${JSON.stringify(commands)});
console.log('went on after the prepare step');
await prepared.check(${JSON.stringify(script)});
console.log('went on after the check');
await prepared.close();
`;

interface Moment {
  readonly commands: (mark: string) => readonly string[];
  readonly script: (mark: string) => string;
  readonly isReached: (folder: string, caller: number) => boolean;
  readonly ownProcesses: number;
}

const copiesWith = (folder: string, file: string): string[] =>
  readdirSync(folder).filter((name) => existsSync(join(folder, name, 'copy', file)));

function secondCloneWaits(): (folder: string) => boolean {
  const clones = new Set<string>();
  return (folder) => {
    for (const name of copiesWith(folder, '.iso-tmp/check.sh')) clones.add(name);
    return clones.size === 2;
  };
}

const PREPARING: Moment = {
  commands: (mark) => [`touch started; perl -e 'sleep 97' ${mark}`],
  script: () => 'exit 10',
  isReached: (folder) => copiesWith(folder, 'started').length > 0,
  ownProcesses: 1,
};

const CHECKING: Moment = {
  commands: () => [],
  script: LEAVES_A_CHILD,
  isReached: (folder) => copiesWith(folder, 'started').length > 0,
  ownProcesses: 4,
};

const ROW_STARTS: Moment = {
  commands: () => [],
  script: () => 'exit 10',
  isReached: (_folder, caller) => pidsOf('-P', String(caller), '-f', 'Atomics.wait').length > 0,
  ownProcesses: 2,
};

const TRAPPING: Moment = {
  commands: () => [],
  script: (mark) => `trap 'exit 10' TERM; touch started; perl -e 'sleep 1 for 1..97' ${mark} & wait; exit 10`,
  isReached: (folder) => copiesWith(folder, 'started').length > 0,
  ownProcesses: 4,
};

const pausing = (): Moment => ({
  commands: () => [],
  script: () => 'exit 10',
  isReached: secondCloneWaits(),
  ownProcesses: 2,
});

function pidsOf(...args: readonly string[]): number[] {
  const { stdout } = spawnSync('/usr/bin/pgrep', args, { encoding: 'utf8' });
  return stdout.split('\n').filter(Boolean).map(Number);
}

async function endedDuring(moment: Moment, signal?: NodeJS.Signals) {
  const root = realpathSync(temporaryFolder('stopped-check-'));
  const folder = join(root, 'temporary');
  mkdirSync(folder);
  const mark = `child-${machine.randomId()}`;
  const repository = madeUpRepository(join(root, 'source'), { 'a.txt': 'a\n' });
  const caller = callerOf(repository, moment.commands(mark), moment.script(mark));
  const env = machine.baseEnvironment({ TMPDIR: folder });
  const child = spawn(process.execPath, ['--input-type=module', '-e', caller], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(child, 'close');
  let out = '';
  child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()));
  while (child.exitCode === null && !moment.isReached(folder, child.pid ?? 0)) await clock.sleep(10);
  const own = [...new Set([...pidsOf('-P', String(child.pid)), ...pidsOf('-f', mark)])].filter(
    (pid) => pid !== child.pid,
  );
  if (signal !== undefined) child.kill(signal);
  const [code] = await closed;
  const alive = own.filter((pid) => proc.isAlive(pid));
  for (const pid of alive) process.kill(pid, 'SIGKILL');
  const folders = readdirSync(folder);
  rmSync(root, { recursive: true, force: true });
  return { code, alive, folders, wentOn: out.includes('after the check'), started: own.length >= moment.ownProcesses };
}

describe('success cases', () => {
  it.runIf(onMac)('leaves no process and no folder when no signal arrives, and ends with 0', async () => {
    // ARRANGE
    const moment = pausing();
    // ACT
    const actual = await endedDuring(moment);
    // ASSERT
    expect(actual).toEqual({ code: 0, alive: [], folders: [], wentOn: true, started: true });
  });
});

describe('failure cases', () => {
  it.runIf(onMac).each<[NodeJS.Signals, string, { readonly moment: Moment; readonly code: number }]>([
    ['SIGINT', 'the prepare step', { moment: PREPARING, code: 130 }],
    ['SIGTERM', 'the prepare step', { moment: PREPARING, code: 143 }],
    ['SIGHUP', 'the prepare step', { moment: PREPARING, code: 129 }],
    ['SIGINT', 'a check', { moment: CHECKING, code: 130 }],
    ['SIGTERM', 'a check', { moment: CHECKING, code: 143 }],
    ['SIGHUP', 'a check', { moment: CHECKING, code: 129 }],
  ])('leaves no process and no folder after %s during %s', async (signal, _name, { moment, code }) => {
    // ARRANGE
    const expected = { code, alive: [], folders: [], wentOn: false, started: true };
    // ACT
    const actual = await endedDuring(moment, signal);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it.runIf(onMac).each<[NodeJS.Signals, string, { readonly moment: Moment; readonly code: number }]>([
    ['SIGINT', 'while the row of our own refusals starts', { moment: ROW_STARTS, code: 130 }],
    ['SIGTERM', 'while the row of our own refusals starts', { moment: ROW_STARTS, code: 143 }],
    ['SIGTERM', 'while a script runs that ends as if nothing happened', { moment: TRAPPING, code: 143 }],
  ])('never answers after %s %s', async (signal, _name, { moment, code }) => {
    // ARRANGE
    const expected = { code, alive: [], folders: [], wentOn: false, started: true };
    // ACT
    const actual = await endedDuring(moment, signal);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.runIf(onMac).each<[NodeJS.Signals, number]>([
    ['SIGINT', 130],
    ['SIGTERM', 143],
    ['SIGHUP', 129],
  ])('starts no second run after %s in the pause between two runs', async (signal, code) => {
    // ARRANGE
    const moment = pausing();
    // ACT
    const actual = await endedDuring(moment, signal);
    // ASSERT
    expect(actual).toEqual({ code, alive: [], folders: [], wentOn: false, started: true });
  });
});
