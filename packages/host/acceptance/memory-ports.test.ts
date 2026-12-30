import { hostPorts, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, ProcessEnvironment, ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { temporaryFolder } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const request = (command: string): ProcessRequest => ({
  command,
  args: [],
  cwd: '/project' as AbsolutePath,
  environment: {} as ProcessEnvironment,
  output: 'capture',
});

describe('success cases', () => {
  it('records each process and starts none, with success as the answer', async () => {
    // ARRANGE
    const ports = memoryPorts();
    const silent = { code: 0, stdout: '', stderr: '' };

    // ACT
    const answers = [await ports.proc.run(request('first')), await ports.proc.run(request('second'))];

    // ASSERT
    expect(answers).toMatchObject([silent, silent]);
    expect(ports.ran().map(({ command }) => command)).toEqual(['first', 'second']);
  });

  it('answers as the test scripts it, and lets the answer change files', async () => {
    // ARRANGE
    const ports = memoryPorts({
      files: { '/project/old.txt': 'old' },
      respond: ({ command }, files) => {
        files.write('/project/out/report.txt', `by ${command}`);
        files.remove('/project/old.txt');
        return { code: 7, stdout: 'said', stderr: '', milliseconds: 0 };
      },
    });

    // ACT
    const answer = await ports.proc.run(request('tool'));

    // ASSERT
    expect(answer).toMatchObject({ code: 7, stdout: 'said' });
    expect(ports.fs.read('/project/out/report.txt' as AbsolutePath)).toEqual({ kind: 'text', text: 'by tool' });
    expect(ports.fs.read('/project/old.txt' as AbsolutePath)).toEqual({ kind: 'missing' });
  });

  it('describes the machine that the test asks for', () => {
    // ARRANGE
    const seed = {
      cores: 2,
      platform: 'linux',
      interactive: true,
      stateDirectory: '/my-state',
      configDirectory: '/my-config',
    };

    // ACT
    const { machine } = memoryPorts(seed);

    // ASSERT
    expect(machine).toMatchObject(seed);
  });

  it('moves its clock only by sleeping, and runs a repeated task at each due time', async () => {
    // ARRANGE
    const { clock } = memoryPorts({ startedAt: 1_000 });
    const seen: number[] = [];
    const [due, end] = [[1_010, 1_020], 1_025];
    clock.repeat(10, () => seen.push(clock.now()));

    // ACT
    await clock.sleep(25);

    // ASSERT
    expect(seen).toEqual(due);
    expect(clock.now()).toBe(end);
  });

  it('gives the real files to a test that sets only the variables', () => {
    // ARRANGE
    const ports = hostPorts({ ONLY: 'this' });
    const folder = temporaryFolder() as AbsolutePath;
    const nothing: unknown[] = [];

    // ACT
    const listed = ports.fs.list(folder);

    // ASSERT
    expect(listed).toEqual(nothing);
    expect(ports.machine.variables).toEqual({ ONLY: 'this' });
  });
});

describe('failure cases', () => {
  it('sends an interrupt to everyone who still listens', () => {
    // ARRANGE
    const ports = memoryPorts();
    const seen: string[] = [];
    const stop = ports.machine.onInterrupt((signal) => seen.push(`first ${signal}`));
    ports.machine.onInterrupt((signal) => seen.push(`second ${signal}`));

    // ACT
    ports.interrupt();
    stop();
    ports.interrupt('SIGTERM');

    // ASSERT
    expect(seen).toEqual(['first SIGINT', 'second SIGINT', 'second SIGTERM']);
  });
});

describe('edge cases', () => {
  it('replays the processor samples and stays at the last one', () => {
    // ARRANGE
    const [first, last] = [[{ idle: 1, busy: 1 }], [{ idle: 2, busy: 5 }]];
    const { machine } = memoryPorts({ cpuTimes: [first, last] });

    // ACT
    const samples = [machine.cpuTimes(), machine.cpuTimes(), machine.cpuTimes()];

    // ASSERT
    expect(samples).toEqual([first, last, last]);
  });

  it('plays another process, alive and with a start time', () => {
    // ARRANGE
    const { proc } = memoryPorts({ pid: 7, isAlive: (pid) => pid === 9, starts: { 9: 'yesterday' } });

    // ACT
    const answers = [proc.pid, proc.isAlive(9), proc.startTime(9), proc.isAlive(8)];

    // ASSERT
    expect(answers).toEqual([7, true, 'yesterday', false]);
  });
});
