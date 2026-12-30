import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EpochMilliseconds, Ports, PreparedCommit } from '@hancrafted/kernel';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { nodeClock } from '../node-clock.impure.ts';
import { openCheckWorld } from '../testing/check-world.impure.ts';
import type { CheckWorld } from '../testing/check-world.types.ts';
import { processesWith } from '../testing/row-process.impure.ts';
import { silentRow } from '../testing/silent-row.impure.ts';

const onMac = process.platform === 'darwin';

const CLOSING_MILLISECONDS = 60_000;

const HOUR_MILLISECONDS = 3_600_000;

const CLOSED_FOLDER = '/private/tmp';

const WORLD = fileURLToPath(new URL('../testing/check-world.impure.ts', import.meta.url));

const CHECKS_ONCE = `import { openCheckWorld } from ${JSON.stringify(WORLD)};
const world = openCheckWorld();
const report = await (await world.prepare()).check('date; exit 10');
await world.close();
console.log(report.verdict + ': ' + report.reasons.join('; '));
`;

const TELLS_ITS_TIME = `node -e 'console.log(String(process.hrtime.bigint()))'; sleep 0.5
node -e 'console.log(String(process.hrtime.bigint()))'; exit 10`;

const HOLDS_THE_OUTPUT = (file: string): string => `perl -MPOSIX -e '
  exit if fork; setsid; open(my $f, ">", $ARGV[0]); print $f $$; close $f; sleep 97' '${file}'`;

const lateAfter = async (milliseconds: number): Promise<string> => {
  await nodeClock.sleep(milliseconds);
  return 'too late';
};

function withClockThatIsSet(ports: Ports): Ports {
  let questions = 0;
  const now = (): EpochMilliseconds => {
    questions += 1;
    return (ports.clock.now() + (questions % 2 === 0 ? HOUR_MILLISECONDS : -HOUR_MILLISECONDS)) as EpochMilliseconds;
  };
  return { ...ports, clock: { ...ports.clock, now } };
}

let world: CheckWorld;

async function preparedWithSilentRow(): Promise<PreparedCommit> {
  const silence = join(world.root, 'silence-of-limits');
  const prepared = await world.prepare([], { rowProgram: world.program('quiet-row', silentRow(silence)) });
  await prepared.check('exit 10');
  writeFileSync(silence, '');
  return prepared;
}

beforeAll(() => {
  if (onMac) world = openCheckWorld();
});

afterEach(() => (onMac ? world.closePrepared() : undefined), CLOSING_MILLISECONDS);

afterAll(() => (onMac ? world.close() : undefined), CLOSING_MILLISECONDS);

describe('success cases', () => {
  it.runIf(onMac)('trusts a check that ends within the time of the caller', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check('exit 10', { milliseconds: 60_000 });
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
  });

  it.runIf(onMac)('runs checks of one copy one after the other, also when both are asked for at once', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const reports = await Promise.all([prepared.check(TELLS_ITS_TIME), prepared.check(TELLS_ITS_TIME)]);
    // ASSERT
    const times = reports.flatMap(({ runs }) => runs.flatMap(({ output }) => output.trim().split('\n').map(BigInt)));
    expect(reports).toMatchObject([{ verdict: 'trusted' }, { verdict: 'trusted' }]);
    expect(times).toHaveLength(8);
    expect(times).toEqual(times.toSorted((one, other) => (one < other ? -1 : 1)));
  });
});

describe('failure cases', () => {
  it.runIf(onMac)('has no time left for a script that is slower than the caller can wait', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    const pending = prepared.check('sleep 30; exit 10', { milliseconds: 1500 });
    // ACT
    const report = await Promise.race([pending, lateAfter(8000)]);
    // ASSERT
    expect(report).toMatchObject({ verdict: 'unusable', reasons: ['no time left'] });
  });

  it.runIf(onMac)('counts the repeats against the time of the caller', async () => {
    // ARRANGE
    const prepared = await preparedWithSilentRow();
    // ACT
    const report = await prepared.check('exit 10', { milliseconds: 5000 });
    // ASSERT
    expect(report).toMatchObject({ verdict: 'unusable', reasons: ['no time left'] });
  });

  it.runIf(onMac)('starts nothing when no time is left at all', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    const before = world.folders.length;
    // ACT
    const report = await prepared.check('exit 10', { milliseconds: 0 });
    await prepared.close();
    // ASSERT
    expect(report).toEqual({ verdict: 'unusable', runs: [], reasons: ['no time left'] });
    expect(world.folders).toHaveLength(before);
  });

  it.runIf(onMac)('refuses a check after close, and starts no reader for it', async () => {
    // ARRANGE
    const pids = join(world.root, 'readers-after-close');
    const logProgram = world.program('late-log', `#!/bin/sh\necho $$ >> '${pids}'\nexec /usr/bin/log "$@"\n`);
    const prepared = await world.prepare([], { logProgram });
    await prepared.close();
    // ACT
    const late = prepared.check('exit 10');
    // ASSERT
    await expect(late).rejects.toThrow('this prepared copy is closed');
    expect(existsSync(pids)).toBe(false);
  });

  it.runIf(onMac)('ends the prepare step in time when a child that left the group holds the output', async () => {
    // ARRANGE
    const file = join(world.root, 'holder');
    const pending = world.prepare([HOLDS_THE_OUTPUT(file)], { prepareLimitMilliseconds: 1000 });
    // ACT
    const prepared = await Promise.race([pending.then(({ problem }) => problem), lateAfter(20_000)]);
    process.kill(Number(readFileSync(file, 'utf8')));
    // ASSERT
    expect(prepared).toMatch(/did not end in time: $/);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('trusts a harmless script also when a script in a closed folder started all of this', () => {
    // ARRANGE
    const folder = mkdtempSync(join(CLOSED_FOLDER, 'started-by-'));
    const file = join(folder, 'start.mjs');
    writeFileSync(file, `#!${process.execPath}\n${CHECKS_ONCE}`, { mode: 0o755 });
    // ACT
    const { stdout } = spawnSync(file, { encoding: 'utf8' });
    rmSync(folder, { recursive: true });
    // ASSERT
    expect(stdout.trim()).toBe('trusted:');
  });

  it.runIf(onMac)('does not care about a clock that is set forth and back all the time', async () => {
    // ARRANGE
    const own = openCheckWorld(withClockThatIsSet);
    const prepared = await own.prepare(['true']);
    // ACT
    const report = await prepared.check('exit 10');
    // ASSERT
    expect(prepared.problem).toBeUndefined();
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
    await own.close();
  });

  it.runIf(onMac)('lets the script of a check without time left not go on in the background', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    await prepared.check('sleep 96.5; exit 10', { milliseconds: 1500 });
    // ACT
    await prepared.close();
    // ASSERT
    expect(processesWith('^sleep 96.5')).toEqual([]);
  });
});
