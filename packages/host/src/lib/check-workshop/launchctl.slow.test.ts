import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nodeMachine } from '../node-machine.impure.ts';
import { openCheckWorld } from '../testing/check-world.impure.ts';
import type { CheckWorld } from '../testing/check-world.types.ts';

const LAUNCHCTL = '/bin/launchctl';

const onMac = process.platform === 'darwin';

const OWN = `hancrafted-test-${nodeMachine().randomId()}`;

const RUNNING = `${OWN}-running`;

const PLANTED = `${OWN}-planted`;

const launchctl = (...args: string[]) => spawnSync(LAUNCHCTL, args, { encoding: 'utf8' });

const isLoaded = (label: string): boolean => launchctl('list', label).status === 0;

let world: CheckWorld;

beforeAll(() => {
  if (!onMac) return;
  world = openCheckWorld();
  launchctl('submit', '-l', RUNNING, '--', '/bin/sleep', '120');
});

afterAll(async () => {
  if (!onMac) return;
  for (const label of [RUNNING, PLANTED]) launchctl('remove', label);
  launchctl('unsetenv', PLANTED);
  await world.close();
});

describe('success cases', () => {
  it.runIf(onMac)('finds the job that this test started from outside', () => {
    // ARRANGE
    const label = RUNNING;
    // ACT
    const actual = isLoaded(label);
    // ASSERT
    expect(actual).toBe(true);
  });
});

describe('failure cases', () => {
  it.runIf(onMac)('lets no script start or load a job', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    const proof = join(world.root, 'job-ran');
    const plist = `<plist version="1.0"><dict><key>Label</key><string>${PLANTED}</string><key>RunAtLoad</key><true/>
<key>ProgramArguments</key><array><string>/usr/bin/touch</string><string>${proof}</string></array></dict></plist>`;
    const script = `launchctl submit -l ${PLANTED} -- /usr/bin/touch '${proof}'
echo '${plist}' > job.plist; launchctl load job.plist; launchctl bootstrap gui/$(id -u) job.plist; sleep 0.5; exit 10`;
    // ACT
    const report = await prepared.check(script);
    // ASSERT
    expect(report.runs.at(-1)?.exitCode).toBe(10);
    expect([isLoaded(PLANTED), existsSync(proof)]).toEqual([false, false]);
  });

  it.runIf(onMac)('lets no script remove a job or change the session', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    const script = `launchctl remove ${RUNNING}; launchctl bootout gui/$(id -u)/${RUNNING}
launchctl setenv ${PLANTED} planted; exit 10`;
    // ACT
    const report = await prepared.check(script);
    // ASSERT
    expect(report.runs.at(-1)?.exitCode).toBe(10);
    expect(isLoaded(RUNNING)).toBe(true);
    expect(launchctl('getenv', PLANTED).stdout.trim()).toBe('');
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('finds no job that nobody started', () => {
    // ARRANGE
    const label = `${OWN}-nobody`;
    // ACT
    const actual = isLoaded(label);
    // ASSERT
    expect(actual).toBe(false);
  });
});
