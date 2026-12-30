import type { CheckRun, CheckWorkshop } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';
import { nodePorts } from '../node-ports.impure.ts';
import { madeUpRepository, temporaryFolder } from '../testing/made-up-repository.impure.ts';
import { hostCheckWorkshop } from './check-workshop.impure.ts';
import { memoryCheckWorkshop } from './memory-check-workshop.impure.ts';

const HARMLESS = 'echo proof; exit 10';

const FORBIDDEN = 'curl -s -m 2 http://127.0.0.1:9/ || true; exit 10';

const CHANGING = 'exit $(( $(date +%s) % 200 ))';

const BROKEN = 'exit 7';

const OUTCOMES: Record<string, (turn: 1 | 2) => Partial<CheckRun>> = {
  [HARMLESS]: () => ({ exitCode: 10, output: 'proof\n' }),
  [FORBIDDEN]: () => ({ exitCode: 10, refusals: ['network-outbound remote:*:9 (curl)'] }),
  [CHANGING]: (turn) => ({ exitCode: turn }),
};

const memory = memoryCheckWorkshop({
  problem: (commands) => (commands.includes(BROKEN) ? 'the prepare command "exit 7" ended with code 7: ' : undefined),
  run: (script, turn) => OUTCOMES[script]?.(turn) ?? {},
});

const repository = madeUpRepository(temporaryFolder('check-contract-'), { 'a.txt': 'a\n' });

const ADAPTERS: [string, CheckWorkshop][] = [['memory', memory]];
if (process.platform === 'darwin') ADAPTERS.push(['host', hostCheckWorkshop(nodePorts())]);

const prepare = (workshop: CheckWorkshop, commands: readonly string[] = []) =>
  workshop.prepare({ repository, commit: 'HEAD' }, commands);

afterAll(() => nodePorts().fs.remove(repository));

describe('success cases', () => {
  it.each(ADAPTERS)('%s trusts a harmless script and gives its exit code and both runs', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop);
    // ACT
    const report = await prepared.check(HARMLESS);
    // ASSERT
    const run = { exitCode: 10, output: 'proof\n', timedOut: false, refusals: [] };
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, runs: [run, run], reasons: [] });
    await prepared.close();
  });

  it.each(ADAPTERS)('%s names a place where an agent works on the prepared copy', async (_name, workshop) => {
    // ARRANGE
    const commands = ['true'];
    // ACT
    const prepared = await prepare(workshop, commands);
    // ASSERT
    expect(prepared.place).toMatchObject({ kind: 'isolated', repository });
    expect(prepared.place.preparedCopy).toMatch(/^\//);
    expect(prepared).not.toHaveProperty('problem');
    await prepared.close();
  });
});

describe('failure cases', () => {
  it.each(ADAPTERS)('%s does not trust a script that tries something forbidden', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop);
    const reason = /^run [12] tried something forbidden: (?:.*; )?network-outbound /;
    // ACT
    const report = await prepared.check(FORBIDDEN);
    // ASSERT
    expect(report).toMatchObject({
      verdict: 'unusable',
      reasons: expect.arrayContaining([expect.stringMatching(reason)]),
    });
    expect(report).not.toHaveProperty('exitCode');
    await prepared.close();
  });

  it.each(ADAPTERS)('%s does not trust a script that ends differently the second time', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop);
    const reason = /^the two runs ended with different codes, /;
    // ACT
    const report = await prepared.check(CHANGING);
    // ASSERT
    expect(report).toMatchObject({ verdict: 'unusable', runs: [{}, {}], reasons: [expect.stringMatching(reason)] });
    await prepared.close();
  });

  it.each(ADAPTERS)('%s runs no script after a prepare command that failed', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop, [BROKEN]);
    // ACT
    const report = await prepared.check(HARMLESS);
    // ASSERT
    expect(prepared.problem).toMatch(/"exit 7" ended with code 7/);
    expect(report).toEqual({ verdict: 'unusable', runs: [], reasons: [prepared.problem] });
    await prepared.close();
  });
});

describe('edge cases', () => {
  it.each(ADAPTERS)('%s has no time left for a check when the caller has none', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop);
    // ACT
    const report = await prepared.check(HARMLESS, { milliseconds: 0 });
    // ASSERT
    expect(report).toEqual({ verdict: 'unusable', runs: [], reasons: ['no time left'] });
    await prepared.close();
  });

  it.each(ADAPTERS)('%s takes a time that is longer than a timer can wait', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop);
    // ACT
    const report = await prepared.check(HARMLESS, { milliseconds: 2 ** 31 });
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
    await prepared.close();
  });

  it.each(ADAPTERS)('%s refuses a check whose time is no number', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop);
    // ACT
    const report = prepared.check(HARMLESS, { milliseconds: Number.NaN });
    // ASSERT
    await expect(report).rejects.toThrow('the time for a check is no number');
    await prepared.close();
  });

  it.each(ADAPTERS)('%s refuses a check after close', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop);
    await prepared.close();
    // ACT
    const late = prepared.check(HARMLESS);
    // ASSERT
    await expect(late).rejects.toThrow('this prepared copy is closed');
  });

  it.each(ADAPTERS)('%s can be closed twice', async (_name, workshop) => {
    // ARRANGE
    const prepared = await prepare(workshop);
    // ACT
    const closing = Promise.all([prepared.close(), prepared.close()]);
    // ASSERT
    await expect(closing).resolves.toHaveLength(2);
  });
});
