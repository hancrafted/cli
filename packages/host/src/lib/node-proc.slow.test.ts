import { spawn, spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { constants } from 'node:os';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { nodePorts } from './node-ports.impure.ts';

const { proc } = nodePorts();

const PORTS = fileURLToPath(new URL('node-ports.impure.ts', import.meta.url));

const SLEEPS = 'setInterval(() => undefined, 1000)';

const IGNORES_TERM = `process.on('SIGTERM', () => undefined); ${SLEEPS}`;

const TELLS_OF_TERM = `process.on('SIGTERM', () => require('node:fs').writeFileSync('ending', 'x')); ${SLEEPS}`;

const STARTS_ANOTHER_WHILE_ENDING = `
const startAnother = () => {
  if (fs.read(folder + '/ending').kind !== 'text') return;
  clearInterval(later);
  const another = { command: process.execPath, args: ['-e', "console.log('went on')"], cwd: folder };
  void proc.run({ ...another, environment: machine.baseEnvironment(), output: 'inherit' });
};
const later = setInterval(startAnother, 20);
`;

const agentThat = (behaviour: string): string => `
const { mkdirSync, chmodSync, writeFileSync } = require('node:fs');
const { spawn } = require('node:child_process');
const child = spawn(process.execPath, ['-e', ${JSON.stringify(behaviour)}], { stdio: 'ignore' });
${behaviour};
mkdirSync('closed/inside', { recursive: true });
chmodSync('closed', 0);
setTimeout(() => writeFileSync('pids', process.pid + ' ' + child.pid), 300);
`;

const KEEPS_WRITING = `
const { mkdirSync, writeFileSync } = require('node:fs');
const folder = process.cwd();
let count = 0;
process.on('uncaughtException', () => undefined);
setInterval(() => mkdirSync(folder + '/copy/' + (count += 1), { recursive: true }), 1);
setTimeout(() => writeFileSync('pids', process.pid + ' ' + process.pid), 300);
`;

const callerOf = (agent: string, { owner = '', limit = 'timeoutMilliseconds: 60_000' } = {}): string => `
import { nodePorts } from ${JSON.stringify(PORTS)};
const { fs, proc, machine } = nodePorts();
${owner}
const folder = fs.makeTemporaryDirectory('signal-test-');
const args = ['-e', ${JSON.stringify(agent)}];
const request = { command: process.execPath, args, cwd: folder, environment: machine.baseEnvironment() };
void proc.run({ ...request, output: 'capture', ${limit} }).then(() => console.log('went on'));
const tellPids = () => {
  const read = fs.read(folder + '/pids');
  if (read.kind !== 'text' || !/^\\d+ \\d+$/.test(read.text)) return;
  clearInterval(wait);
  console.log(JSON.stringify({ folder, pids: [...new Set(read.text.split(' ').map(Number))] }));
};
const wait = setInterval(tellPids, 20);
`;

const FOLDERS_COME_AND_GO = `
import { nodePorts } from ${JSON.stringify(PORTS)};
const { fs } = nodePorts();
const folder = fs.makeTemporaryDirectory('signal-test-');
const turn = () => {
  fs.remove(fs.makeTemporaryDirectory('signal-test-'));
  setImmediate(turn);
};
turn();
setTimeout(() => process.exit(9), 3000);
setTimeout(() => console.log(JSON.stringify({ folder, pids: [] })), 300);
`;

interface Started {
  readonly folder: string;
  readonly pids: readonly number[];
}

async function stopped(script: string, ...signals: readonly NodeJS.Signals[]) {
  const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let out = '';
  const started = await new Promise<Started>((resolve) => {
    child.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString();
      if (out.endsWith('}\n')) resolve(JSON.parse(out) as Started);
    });
  });
  const ended = new Promise<number | null>((resolve) => child.on('close', resolve));
  for (const signal of signals) {
    await new Promise((settled) => setTimeout(settled, 200));
    child.kill(signal);
  }
  const code = await ended;
  const left = { alive: started.pids.filter((pid) => proc.isAlive(pid)), folder: existsSync(started.folder) };
  for (const pid of left.alive) process.kill(pid, 'SIGKILL');
  if (left.folder) {
    spawnSync('chmod', ['-R', 'u+rwX', started.folder]);
    rmSync(started.folder, { recursive: true, maxRetries: 3 });
  }
  return { code, left, wentOn: out.includes('went on') };
}

const NOTHING = { alive: [], folder: false };

describe.skipIf(process.platform === 'win32')('failure cases', () => {
  it.each(['SIGINT', 'SIGTERM', 'SIGHUP'] as const)(
    'ends the process group and removes the temporary folder on %s, then ends with the usual code',
    async (signal) => {
      // ARRANGE
      const script = callerOf(agentThat(SLEEPS));
      // ACT
      const actual = await stopped(script, signal);
      // ASSERT
      expect(actual).toMatchObject({ code: 128 + constants.signals[signal], left: NOTHING, wentOn: false });
    },
  );

  it('ends a child without a time limit too, so that it writes nothing into a removed folder', async () => {
    // ARRANGE
    const script = callerOf(KEEPS_WRITING, { limit: '' });
    // ACT
    const actual = await stopped(script, 'SIGTERM');
    // ASSERT
    expect(actual).toMatchObject({ code: 143, left: NOTHING, wentOn: false });
  });

  it('misses no signal while folders come and go', async () => {
    // ARRANGE
    const callers = Array.from({ length: 8 }, () => FOLDERS_COME_AND_GO);
    // ACT
    const actual = await Promise.all(callers.map((script) => stopped(script, 'SIGTERM')));
    // ASSERT
    expect(actual).toEqual(callers.map(() => ({ code: 143, left: NOTHING, wentOn: false })));
  });

  it('kills a group that ignores SIGTERM after a while', async () => {
    // ARRANGE
    const script = callerOf(agentThat(IGNORES_TERM));
    // ACT
    const actual = await stopped(script, 'SIGINT');
    // ASSERT
    expect(actual).toMatchObject({ code: 130, left: NOTHING });
  });

  it('starts no other program while the command is ending', async () => {
    // ARRANGE
    const script = callerOf(agentThat(TELLS_OF_TERM), { owner: STARTS_ANOTHER_WHILE_ENDING });
    // ACT
    const actual = await stopped(script, 'SIGTERM');
    // ASSERT
    expect(actual).toEqual({ code: 143, left: NOTHING, wentOn: false });
  });

  it('does not wait for a group after a second signal', async () => {
    // ARRANGE
    const script = callerOf(agentThat(IGNORES_TERM));
    const order: string[] = [];
    const patient = stopped(script, 'SIGINT').then(() => order.push('one signal'));
    // ACT
    const actual = await stopped(script, 'SIGINT', 'SIGTERM').finally(() => order.push('two signals'));
    await patient;
    // ASSERT
    expect(actual).toMatchObject({ code: 143, left: NOTHING });
    expect(order).toEqual(['two signals', 'one signal']);
  });

  it('ends the group and leaves the rest to a command that handles the signal itself', async () => {
    // ARRANGE
    const owner = 'machine.onInterrupt(() => setTimeout(() => process.exit(7), 1000));';
    // ACT
    const actual = await stopped(callerOf(agentThat(SLEEPS), { owner }), 'SIGTERM');
    // ASSERT
    expect(actual).toMatchObject({ code: 7, left: { alive: [], folder: true }, wentOn: true });
  });
});
