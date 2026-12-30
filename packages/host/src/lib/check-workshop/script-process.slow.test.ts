import { afterAll, describe, expect, it } from 'vitest';
import { nodeClock } from '../node-clock.impure.ts';
import { nodeMachine } from '../node-machine.impure.ts';
import { processesWith } from '../testing/row-process.impure.ts';
import { startScript } from './script-process.impure.ts';

const onMac = process.platform === 'darwin';

const MARK = `holds-${nodeMachine().randomId()}`;

const HOLDS_THE_OUTPUT = ['-MPOSIX', '-e', '$| = 1; print "held"; exit 3 if fork; setsid; sleep 97', MARK];

const start = (args: readonly string[], limitMilliseconds = 20_000) =>
  startScript({
    command: '/usr/bin/perl',
    args,
    cwd: '/',
    environment: nodeMachine().baseEnvironment(),
    limitMilliseconds,
  });

afterAll(() => {
  if (onMac) for (const pid of processesWith(MARK)) process.kill(pid, 'SIGKILL');
});

describe('success cases', () => {
  it.runIf(onMac)('gives the exit code and the output with the errors', async () => {
    // ARRANGE
    const script = start(['-e', '$| = 1; print "out "; print STDERR "err"; exit 7']);
    // ACT
    const end = await script.ended;
    // ASSERT
    expect(end).toMatchObject({ exitCode: 7, timedOut: false });
    expect(await script.output()).toBe('out err');
  });
});

describe('failure cases', () => {
  it.runIf(onMac)('ends a script that is too slow', async () => {
    // ARRANGE
    const script = start(['-e', 'sleep 97'], 300);
    // ACT
    const end = await script.ended;
    // ASSERT
    expect(end).toMatchObject({ exitCode: null, timedOut: true });
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('waits one second for the last output, not until a stranger that holds it ends', async () => {
    // ARRANGE
    const script = start(HOLDS_THE_OUTPUT);
    const late = nodeClock.sleep(5000).then(() => 'too late');
    // ACT
    const end = await script.ended;
    const actual = await Promise.race([script.output(), late]);
    // ASSERT
    expect([end.exitCode, actual]).toEqual([3, 'held']);
    expect(processesWith(MARK)).toHaveLength(1);
  });
});
