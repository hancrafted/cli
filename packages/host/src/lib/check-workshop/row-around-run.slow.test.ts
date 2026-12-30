import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Ports, PreparedCommit, ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { nodeClock } from '../node-clock.impure.ts';
import { openCheckWorld } from '../testing/check-world.impure.ts';
import { holdRow, rowOf } from '../testing/row-process.impure.ts';
import { silentRow } from '../testing/silent-row.impure.ts';

const onMac = process.platform === 'darwin';

const LEAD_MILLISECONDS = 350;

const FOLDERS_WITHOUT_REPEAT = 3;

const isSearch = ({ args }: ProcessRequest): boolean => args.some((text) => text.includes('sandbox_check'));

interface Moment {
  prepared?: PreparedCommit;
  isOver: boolean;
}

async function holdOnce(moment: Moment, before: number): Promise<void> {
  if (moment.isOver || moment.prepared === undefined) return;
  moment.isOver = true;
  await nodeClock.sleep(before);
  await holdRow(rowOf(moment.prepared));
}

const holdsWhileSearching =
  (moment: Moment) =>
  (ports: Ports): Ports => ({
    ...ports,
    proc: {
      ...ports.proc,
      async run(request) {
        if (isSearch(request)) await holdOnce(moment, 400);
        return ports.proc.run(request);
      },
    },
  });

const holdsBeforeTheScript =
  (moment: Moment) =>
  (ports: Ports): Ports => ({
    ...ports,
    clock: {
      ...ports.clock,
      async sleep(milliseconds) {
        const slept = ports.clock.sleep(milliseconds);
        if (milliseconds >= LEAD_MILLISECONDS) await holdOnce(moment, 90);
        await slept;
      },
    },
  });

const failsToSearch = (ports: Ports): Ports => ({
  ...ports,
  proc: {
    ...ports.proc,
    run: async (request) =>
      isSearch(request) ? { code: 1, stdout: '', stderr: 'made up', milliseconds: 1 } : ports.proc.run(request),
  },
});

describe('success cases', () => {
  it.runIf(onMac)('repeats no run while the row stands around it', async () => {
    // ARRANGE
    const world = openCheckWorld();
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check('exit 10');
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
    expect(world.folders.length).toBeGreaterThanOrEqual(FOLDERS_WITHOUT_REPEAT);
    await world.close();
  });
});

describe('failure cases', () => {
  it.runIf(onMac)('keeps the refusal of a run that also had a gap in its row', async () => {
    // ARRANGE
    const world = openCheckWorld();
    const silence = join(world.root, 'silence');
    const prepared = await world.prepare([], { rowProgram: world.program('silent-row', silentRow(silence)) });
    await prepared.check('exit 10');
    const before = world.folders.length;
    writeFileSync(silence, '');
    // ACT
    const report = await prepared.check(`cat '${world.other}/secret.txt' 2>/dev/null; exit 10`);
    // ASSERT
    expect(report.reasons).toEqual([
      expect.stringMatching(/^run 1 tried something forbidden: (?:.*; )?file-read-data /),
      'the log of macOS did not show every refusal of our own around the run',
    ]);
    expect(world.folders).toHaveLength(before + 1);
    await world.close();
  });

  it.runIf(onMac)('does not trust a run while nobody knows whether its processes ended', async () => {
    // ARRANGE
    const world = openCheckWorld(failsToSearch);
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check('exit 10');
    // ASSERT
    expect(report).toMatchObject({ verdict: 'unusable', runs: [{ exitCode: 10, refusals: [] }] });
    expect(report.reasons).toEqual([expect.stringMatching(/^a process of the script could not be ended, /)]);
    await world.close();
  });
});

describe('edge cases', () => {
  it.runIf(onMac).each([
    ['while the processes of the script were searched', holdsWhileSearching],
    ['right before the script started', holdsBeforeTheScript],
  ])('runs again when the row stood still %s', async (_name, holds) => {
    // ARRANGE
    const moment: Moment = { isOver: false };
    const world = openCheckWorld(holds(moment));
    const prepared = await world.prepare();
    await prepared.check('exit 10');
    const before = world.folders.length;
    moment.prepared = prepared;
    // ACT
    const report = await prepared.check('exit 10');
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
    expect(moment.isOver).toBe(true);
    expect(world.folders.length).toBeGreaterThanOrEqual(before + FOLDERS_WITHOUT_REPEAT);
    await world.close();
  });
});
