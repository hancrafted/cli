import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { commandLine, type Variables } from '../../../tooling/acceptance/hancrafted.ts';
import {
  letTestsFinish,
  poolStatus,
  projectWithHeldTests,
  sharedMachine,
  slotOutput,
  startOrder,
  startVerify,
  statusWithin,
  testEvents,
  untilWaiting,
  workersOnceStarted,
  writeSettings,
  type Project,
  type SharedMachine,
} from './support/shared-machine.ts';

const IDLE = { held: 0, holding: [], waiting: [] };

function asksFor(machine: SharedMachine, sizes: Readonly<Record<string, readonly [number, number]>>): void {
  const profiles = Object.entries({ ...sizes, one: [1, 1] as const }).map(([name, [minTestSlots, maxTestSlots]]) => [
    name,
    { minTestSlots, maxTestSlots },
  ]);
  writeSettings(machine, JSON.stringify({ slots: { profiles: Object.fromEntries(profiles) } }));
}

const poolOf = (slots: number, profile: string): Variables => ({
  HANCRAFTED_CPU_SLOTS: String(slots),
  HANCRAFTED_SLOT_PROFILE: profile,
});

async function grantOneSlotToAPush(machine: SharedMachine, slots: number): Promise<Project> {
  const push = projectWithHeldTests(machine, 'push');
  startVerify(machine, push, { plan: 'push', env: poolOf(slots, 'one') });
  await workersOnceStarted(push);
  return push;
}

function mostWorkersAtOnce(machine: SharedMachine): number {
  let running = 0;
  let most = 0;
  for (const { kind, workers } of testEvents(machine)) {
    running += kind === 'start' ? workers : -workers;
    most = Math.max(most, running);
  }
  return most;
}

describe('success cases', () => {
  it('grants a lone test step its maximum, shows who holds the slots and gets them back', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { wanted: [2, 3] });
    const project = projectWithHeldTests(machine, 'alone');
    const env = poolOf(5, 'wanted');
    const whileRunning = [
      'slot pool: 3 of 5 cpu slots held',
      'holding:',
      `  3 cpu  verify:unit:test  ${project.folder}`,
      'waiting: nobody',
      'slot profile: wanted: cpuPercent 75, pushReserveSlots 2, maxToolSlots 2, minTestSlots 2, maxTestSlots 3',
      `slot settings: ${machine.folder}/config/hancrafted/hancrafted.config.yaml`,
    ];

    // ACT
    const run = startVerify(machine, project, { plan: 'unit', env });
    const workers = await workersOnceStarted(project);
    const running = slotOutput(machine, env);
    letTestsFinish(project);
    const code = await run.status;

    // ASSERT
    expect(workers).toBe(3);
    expect(running.trimEnd().split('\n')).toEqual(whileRunning);
    expect(code).toBe(0);
    expect(poolStatus(machine, { env })).toMatchObject(IDLE);
  });

  it('keeps a second process waiting until the first one releases its slots', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { most: [4, 4] });
    const env = poolOf(5, 'most');
    const [first, second] = [projectWithHeldTests(machine, 'first'), projectWithHeldTests(machine, 'second')];
    const firstRun = startVerify(machine, first, { plan: 'unit', env });
    await workersOnceStarted(first);

    // ACT
    const secondRun = startVerify(machine, second, { plan: 'unit', env });
    await untilWaiting(machine, 1);
    const push = await grantOneSlotToAPush(machine, 5);
    const whileHeld = slotOutput(machine, env);
    letTestsFinish(first, second);
    const codes = await Promise.all([firstRun.status, secondRun.status]);
    const fullPool = [
      'slot pool: 5 of 5 cpu slots held',
      'holding:',
      `  4 cpu  verify:unit:test  ${first.folder}`,
      `  1 cpu  verify:push:test  ${push.folder}`,
      'waiting:',
      `  4 cpu  verify:unit:test  ${second.folder}`,
      'slot profile: most: cpuPercent 75, pushReserveSlots 2, maxToolSlots 2, minTestSlots 4, maxTestSlots 4',
      `slot settings: ${machine.folder}/config/hancrafted/hancrafted.config.yaml`,
    ];

    // ASSERT
    expect(whileHeld.trimEnd().split('\n')).toEqual(fullPool);
    expect(codes).toEqual([0, 0]);
    expect(testEvents(machine).map(({ kind, name }) => `${kind} ${name}`)).toEqual([
      'start first',
      'start push',
      'end first',
      'start second',
      'end second',
    ]);
  });

  it('starts a test step with the slots that are left when they cover its minimum', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { flexible: [2, 3] });
    const env = poolOf(5, 'flexible');
    const [first, second] = [projectWithHeldTests(machine, 'first'), projectWithHeldTests(machine, 'second')];
    startVerify(machine, first, { plan: 'unit', env });
    await workersOnceStarted(first);
    const leftOver = 2;

    // ACT
    startVerify(machine, second, { plan: 'unit', env });
    const workers = await workersOnceStarted(second);

    // ASSERT
    expect(workers).toBe(leftOver);
  });

  it('serves a waiting push first, then a commit, then everything else', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { whole: [4, 4] });
    const env = poolOf(4, 'whole');
    const holder = projectWithHeldTests(machine, 'holder');
    const plans = ['unit', 'commit', 'push'];
    const waiters = plans.map((plan) => projectWithHeldTests(machine, plan));
    const runs = [startVerify(machine, holder, { plan: 'unit', env })];
    await workersOnceStarted(holder);
    for (const [index, project] of waiters.entries()) {
      runs.push(startVerify(machine, project, { plan: plans[index] ?? '', env }));
      await untilWaiting(machine, index + 1);
    }

    // ACT
    letTestsFinish(holder, ...waiters);
    const codes = await Promise.all(runs.map(({ status }) => status));

    // ASSERT
    expect(codes).toEqual([0, 0, 0, 0]);
    expect(startOrder(machine)).toEqual(['holder', 'push', 'commit', 'unit']);
  });

  it('serves runs of one kind in the order in which they came', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { whole: [4, 4] });
    const env = poolOf(4, 'whole');
    const names = ['first', 'second', 'third', 'fourth'];
    const projects = names.map((name) => projectWithHeldTests(machine, name));
    const runs = [];
    for (const [index, project] of projects.entries()) {
      runs.push(startVerify(machine, project, { plan: 'unit', env }));
      await (index === 0 ? workersOnceStarted(project) : untilWaiting(machine, index));
    }

    // ACT
    letTestsFinish(...projects);
    await Promise.all(runs.map(({ status }) => status));

    // ASSERT
    expect(startOrder(machine)).toEqual(names);
  });
});

describe('failure cases', () => {
  it('gives the slots of a killed process to the one that waits, long before a minute is over', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { whole: [4, 4] });
    const env = poolOf(4, 'whole');
    const [victim, waiter] = [projectWithHeldTests(machine, 'victim'), projectWithHeldTests(machine, 'waiter')];
    const victimRun = startVerify(machine, victim, { plan: 'unit', env });
    await workersOnceStarted(victim);
    const waiterRun = startVerify(machine, waiter, { plan: 'unit', env });
    await untilWaiting(machine, 1);
    letTestsFinish(waiter);

    // ACT
    await victimRun.kill();
    const code = await statusWithin(20, waiterRun);

    // ASSERT
    expect(code).toBe(0);
    expect(poolStatus(machine, { env })).toMatchObject(IDLE);
  });

  it('forgets a process that was killed while it waited, long before a minute is over', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { whole: [4, 4] });
    const env = poolOf(4, 'whole');
    const names = ['holder', 'victim', 'next'];
    const [holder, victim, next] = names.map((name) => projectWithHeldTests(machine, name));
    const holderRun = startVerify(machine, holder, { plan: 'unit', env });
    await workersOnceStarted(holder);
    const victimRun = startVerify(machine, victim, { plan: 'unit', env });
    await untilWaiting(machine, 1);
    const nextRun = startVerify(machine, next, { plan: 'unit', env });
    await untilWaiting(machine, 2);

    // ACT
    await victimRun.kill();
    letTestsFinish(holder, next);
    const codes = await Promise.all([holderRun.status, statusWithin(20, nextRun)]);

    // ASSERT
    expect(codes).toEqual([0, 0]);
    expect(startOrder(machine)).toEqual(['holder', 'next']);
  });
});

describe('edge cases', () => {
  it('never runs more workers at once than the pool has slots while nine processes compete', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { pair: [2, 2] });
    const env = poolOf(5, 'pair');
    const names = Array.from({ length: 8 }, (_, index) => `run-${index}`);
    const projects = names.map((name) => projectWithHeldTests(machine, name));
    const start = (some: readonly Project[]) =>
      some.map((project) => startVerify(machine, project, { plan: 'unit', env }));
    const early = start(projects.slice(0, 2));
    await Promise.all(projects.slice(0, 2).map(workersOnceStarted));

    // ACT
    const late = start(projects.slice(2));
    await untilWaiting(machine, 6);
    const push = await grantOneSlotToAPush(machine, 5);
    const crowded = poolStatus(machine, { env });
    letTestsFinish(push, ...projects);
    const codes = await Promise.all([...early, ...late].map(({ status }) => status));

    // ASSERT
    expect(crowded).toMatchObject({ held: 5, capacity: 5 });
    expect(crowded.waiting).toHaveLength(6);
    expect(codes).toEqual(Array(8).fill(0));
    expect(startOrder(machine).toSorted()).toEqual(['push', ...names]);
    expect(mostWorkersAtOnce(machine)).toBe(5);
  });

  it('keeps two of twelve slots free that only a push may take', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { large: [1, 12], small: [1, 2] });
    const names = ['large', 'other', 'push'];
    const [large, other, push] = names.map((name) => projectWithHeldTests(machine, name));
    startVerify(machine, large, { plan: 'unit', env: poolOf(12, 'large') });
    const largeWorkers = await workersOnceStarted(large);
    startVerify(machine, other, { plan: 'unit', env: poolOf(12, 'small') });
    await untilWaiting(machine, 1);
    const fullPool = { held: 12, capacity: 12, waiting: [expect.stringContaining(other.folder)] };

    // ACT
    startVerify(machine, push, { plan: 'push', env: poolOf(12, 'small') });
    const pushWorkers = await workersOnceStarted(push);

    // ASSERT
    expect([largeWorkers, pushWorkers]).toEqual([10, 2]);
    expect(poolStatus(machine, { env: poolOf(12, 'small') })).toMatchObject(fullPool);
  });

  it('lets no small request pass a larger one that waits before it', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { large: [3, 3] });
    const names = ['holder', 'large', 'small'];
    const [holder, large, small] = names.map((name) => projectWithHeldTests(machine, name));
    startVerify(machine, holder, { plan: 'unit', env: poolOf(5, 'large') });
    await workersOnceStarted(holder);
    startVerify(machine, large, { plan: 'unit', env: poolOf(5, 'large') });
    await untilWaiting(machine, 1);

    // ACT
    startVerify(machine, small, { plan: 'unit', env: poolOf(5, 'one') });
    await untilWaiting(machine, 2);
    await grantOneSlotToAPush(machine, 5);
    const status = poolStatus(machine, { env: poolOf(5, 'one') });
    letTestsFinish(holder);
    const workers = await Promise.all([large, small].map(workersOnceStarted));

    // ASSERT
    expect(status).toMatchObject({ held: 4, capacity: 5 });
    expect(status.waiting).toHaveLength(2);
    expect(workers).toEqual([3, 1]);
  });

  it('starts one test step on a machine with no idle core, then only a push until that step ends', async () => {
    // ARRANGE
    const machine = sharedMachine({ cores: 16, idlePercent: 0 });
    asksFor(machine, { pair: [2, 2] });
    const env = poolOf(5, 'pair');
    const [first, second] = [projectWithHeldTests(machine, 'first'), projectWithHeldTests(machine, 'second')];
    startVerify(machine, first, { plan: 'unit', env });
    const firstWorkers = await workersOnceStarted(first);
    startVerify(machine, second, { plan: 'unit', env });
    await untilWaiting(machine, 1);
    const twoSlotsFree = { held: 3, capacity: 5, waiting: [expect.stringContaining(second.folder)] };

    // ACT
    const push = await grantOneSlotToAPush(machine, 5);
    const status = poolStatus(machine, { env });
    letTestsFinish(first, push);
    const secondWorkers = await workersOnceStarted(second);

    // ASSERT
    expect(status).toMatchObject(twoSlotsFree);
    expect([firstWorkers, secondWorkers]).toEqual([2, 2]);
  });

  it('lets a run inside a test step finish within the slots of its parent, which holds the whole pool', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { whole: [4, 8] });
    const env = poolOf(4, 'whole');
    const inner = projectWithHeldTests(machine, 'inner');
    const [command, line] = commandLine('verify', 'unit');
    const nested = [command, ...line].map((word) => `'${word}'`).join(' ');
    const outer = projectWithHeldTests(machine, 'outer', `cd '${inner.folder}' && exec ${nested}`);
    letTestsFinish(inner, outer);

    // ACT
    const code = await startVerify(machine, outer, { plan: 'unit', env }).status;

    // ASSERT
    expect(code).toBe(0);
    expect(startOrder(machine)).toEqual(['outer', 'inner']);
    expect(testEvents(machine).map(({ workers }) => workers)).toEqual([4, 4, 4, 4]);
  });

  it('does not make a process wait that has the pool off or another state folder', async () => {
    // ARRANGE
    const machine = sharedMachine();
    asksFor(machine, { whole: [4, 4] });
    const env = poolOf(4, 'whole');
    const names = ['holder', 'unpooled', 'elsewhere'];
    const [holder, unpooled, elsewhere] = names.map((name) => projectWithHeldTests(machine, name));
    startVerify(machine, holder, { plan: 'unit', env });
    await workersOnceStarted(holder);
    letTestsFinish(unpooled, elsewhere);
    const otherState = { HANCRAFTED_STATE_DIRECTORY: join(machine.folder, 'other-state') };

    // ACT
    const codes = await Promise.all([
      startVerify(machine, unpooled, { plan: 'unit', env: { ...env, HANCRAFTED_SLOTS: 'off' } }).status,
      startVerify(machine, elsewhere, { plan: 'unit', env: { ...env, ...otherState } }).status,
    ]);

    // ASSERT
    expect(codes).toEqual([0, 0]);
    expect(poolStatus(machine, { env }).holding).toEqual([expect.stringContaining(holder.folder)]);
  });
});
