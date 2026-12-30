import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nodeClock } from '../node-clock.impure.ts';
import { nodeMachine } from '../node-machine.impure.ts';
import { openCheckWorld } from '../testing/check-world.impure.ts';
import type { CheckWorld } from '../testing/check-world.types.ts';
import type { RefusalWatch } from './check-workshop.types.ts';
import { openRefusalLog } from './refusal-log.impure.ts';

const SANDBOX_EXEC = '/usr/bin/sandbox-exec';

const onMac = process.platform === 'darwin';

const PREFIX = `made-up-${nodeMachine().randomId()}`;

const TAG = `${PREFIX}-one`;

const ANY_SANDBOX = '(version 1)(allow default)(deny network*)';

const HEADING = 'Filtering the log data using "made up"';

const refusalOf = (name: string): string => `Sandbox: cat(7) deny(1) file-read-data /other/${name}\n${TAG}`;

const STARTED_US = '/tools/started-us';

const questionOf = (program: string, path: string): string =>
  `Sandbox: ${program}(7) allow file-test-existence ${path}\n${TAG}`;

const eventOf = (eventMessage: string): string => JSON.stringify({ processID: 0, eventMessage });

const saying = (...lines: readonly string[]): string =>
  `#!${process.execPath}\nprocess.stdout.write(${JSON.stringify(lines.join('\n'))});\nsetTimeout(() => {}, 2000);\n`;

let world: CheckWorld;

let named = 0;

async function watchOver(...lines: readonly string[]): Promise<RefusalWatch> {
  const log = openRefusalLog(world.program(`saying-${(named += 1)}`, saying(...lines)), PREFIX);
  const watch = log.watch(TAG);
  await nodeClock.sleep(1000);
  log.close();
  return watch;
}

const readFrom = async (...lines: readonly string[]): Promise<readonly string[]> =>
  (await watchOver(...lines)).refusals([STARTED_US]);

beforeAll(() => {
  if (onMac) world = openCheckWorld();
});

afterAll(() => (onMac ? world.close() : undefined));

describe('success cases', () => {
  it.runIf(onMac)('names a refusal, and takes neither the heading nor the refusal of another tag for one', async () => {
    // ARRANGE
    const others = eventOf(refusalOf('other').replace(TAG, `${PREFIX}-two`));
    // ACT
    const actual = await readFrom(HEADING, others, eventOf(refusalOf('a')), '{"count":1,"finished":1}', '');
    // ASSERT
    expect(actual).toEqual(['file-read-data /other/a (cat)']);
  });
});

describe('failure cases', () => {
  it.runIf(onMac)('counts what nobody can read against each run that goes on', async () => {
    // ARRANGE
    const unreadable = ['{"broken', eventOf('<compose failure [illegible log arguments]>'), 'no event', ''];
    // ACT
    const actual = await Promise.all(unreadable.slice(0, 3).map((line) => readFrom(HEADING, line, '')));
    // ASSERT
    const expected = ['something that the log does not name'];
    expect(actual).toEqual([expected, expected, expected]);
  });

  it.runIf(onMac)('names every refusal of one script, not only the first', async () => {
    // ARRANGE
    const lines = [HEADING, eventOf(refusalOf('a')), eventOf(refusalOf('b')), eventOf(refusalOf('c')), ''];
    // ACT
    const actual = await readFrom(...lines);
    // ASSERT
    expect(actual).toEqual(['a', 'b', 'c'].map((name) => expect.stringContaining(name)));
  });

  it.runIf(onMac)('is unclear only while no refusal and no question of the script itself is in the log', async () => {
    // ARRANGE
    const own = eventOf(questionOf('cat', STARTED_US));
    const cut = '{"broken';
    const many = Array.from({ length: 21 }, (_, index) => eventOf(questionOf('cat', `/other/${index}`)));
    const logs = [[own], [cut], [own, cut], [cut, eventOf(refusalOf('a'))], [cut, many[0] ?? ''], many];
    // ACT
    const watches = await Promise.all(logs.map((lines) => watchOver(HEADING, ...lines, '')));
    // ASSERT
    expect(watches.map((watch) => watch.isUnclear([STARTED_US]))).toEqual([false, true, true, false, false, false]);
  });

  it.runIf(onMac)('takes no line of the log from a program that only imitates the kernel', async () => {
    // ARRANGE
    const log = openRefusalLog('/usr/bin/log', PREFIX);
    const watch = log.watch(TAG);
    await nodeClock.sleep(3000);
    // ACT
    spawnSync('/usr/bin/logger', ['-t', 'Sandbox', refusalOf('imitated')]);
    await nodeClock.sleep(2000);
    log.close();
    // ASSERT
    expect(log.complaint()).toBe('');
    expect(watch.refusals([])).toEqual([]);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('counts what launchd refuses to a program against each run that goes on', async () => {
    // ARRANGE
    const log = openRefusalLog('/usr/bin/log', PREFIX);
    const watches = [log.watch(TAG), log.watch(`${PREFIX}-two`)];
    await nodeClock.sleep(3000);
    // ACT
    spawnSync(SANDBOX_EXEC, ['-p', ANY_SANDBOX, '/bin/launchctl', 'list', 'com.made-up.hancrafted-no-job']);
    await nodeClock.sleep(2000);
    log.close();
    // ASSERT
    const expected = ['forbidden-launchd-operation (launchd)'];
    expect(watches.map((watch) => watch.refusals([]))).toEqual([expected, expected]);
  });

  it.runIf(onMac)('leaves out only a question that macOS also asks in our own name', async () => {
    // ARRANGE
    const imitating = `a(7) allow file-test-existence ${STARTED_US}`;
    const messages = [
      questionOf('cat', STARTED_US),
      questionOf('cat', '/other/b'),
      questionOf('cat', `${STARTED_US}\nb`),
      refusalOf(imitating),
      questionOf('cat', STARTED_US).replace('allow', 'deny(1)'),
    ];
    // ACT
    const actual = await Promise.all(messages.map((message) => readFrom(HEADING, eventOf(message), '')));
    // ASSERT
    expect(actual.map((refusals) => refusals.length)).toEqual([0, 1, 1, 1, 1]);
  });

  it.runIf(onMac)('names a refusal also after many questions that macOS asks in our own name', async () => {
    // ARRANGE
    const questions = Array.from({ length: 50 }, (_, index) => eventOf(questionOf(`copy-${index}`, STARTED_US)));
    // ACT
    const actual = await readFrom(HEADING, ...questions, eventOf(refusalOf('a')), '');
    // ASSERT
    expect(actual).toEqual(['file-read-data /other/a (cat)']);
  });

  it.runIf(onMac)('breaks a line at a line feed only, whatever a file name holds', async () => {
    // ARRANGE
    const names = ['a\u2028b', 'a\u2029b', 'a\u0085b', 'a\rb'];
    // ACT
    const actual = await readFrom(HEADING, ...names.map((name) => eventOf(refusalOf(name))), '');
    // ASSERT
    expect(actual).toEqual(['file-read-data /other/a b (cat)']);
  });
});
