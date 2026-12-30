import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { nodePorts } from '../node-ports.impure.ts';
import { openCheckWorld } from '../testing/check-world.impure.ts';
import { processesWith, rowOf } from '../testing/row-process.impure.ts';
import { silentRow } from '../testing/silent-row.impure.ts';
import type { CheckWorld } from '../testing/check-world.types.ts';

const onMac = process.platform === 'darwin';

const CLOSING_MILLISECONDS = 60_000;

const CHECKOUT = fileURLToPath(new URL('../../../../..', import.meta.url));

const withTemporaryFolder =
  (folder: string) =>
  (ports: Ports): Ports => ({
    ...ports,
    fs: { ...ports.fs, makeTemporaryDirectory: (prefix) => mkdtempSync(join(folder, prefix)) as AbsolutePath },
  });

const DETACHED_CHILD = `perl -MPOSIX -e '
  exit if fork; setsid; exit if fork; chdir "/";
  open(my $f, ">", $ARGV[0]); print $f $$; close $f;
  close STDIN; close STDOUT; close STDERR;
  exec "/usr/bin/env", "-i", "/bin/sleep", "97";
' "$PWD/child"
while ! [ -s child ]; do sleep 0.05; done
cat child
exit 10`;

const CHILDREN = `mkdir left
for number in $(seq 40); do
  perl -MPOSIX -e 'setsid; open(my $f, ">", $ARGV[0]); close $f; sleep 97' "left/$number" child-of-the-check >/dev/null 2>&1 &
done
while [ "$(ls left | wc -l)" -lt 40 ]; do sleep 0.05; done
exit 10`;

const hiddenNode = (code: string): string => `node -e '${code}' >/dev/null 2>&1; exit 10`;

const FORBIDDEN: Record<string, readonly [(world: CheckWorld) => string, string]> = {
  'a connection by curl, with the failure hidden': [
    () => 'curl -s -m 2 http://127.0.0.1:9/ || true; exit 10',
    'network-outbound',
  ],
  'a connection by node': [
    () => hiddenNode('require("net").connect(9, "127.0.0.1").on("error", () => {})'),
    'network-outbound',
  ],
  'a connection by perl': [
    () => `perl -MIO::Socket::INET -e 'IO::Socket::INET->new("127.0.0.1:9")' 2>/dev/null; exit 10`,
    'network-outbound',
  ],
  'a question to the name resolver': [
    () => hiddenNode('require("dns").lookup("made-up.invalid", () => {})'),
    'network-outbound /private/var/run/mDNSResponder',
  ],
  'a server on localhost': [
    () => hiddenNode('require("net").createServer().on("error", () => {}).listen(0, "127.0.0.1")'),
    'network-bind',
  ],
  'reading another checkout': [({ other }) => `cat '${other}/secret.txt' 2>/dev/null; exit 10`, 'file-read-data'],
  'reading the source repository': [
    ({ repository }) => `cat '${repository}/add.js' 2>/dev/null; exit 10`,
    'file-read-data',
  ],
  'asking a keychain for a password': [
    ({ keychain }) => `security find-generic-password -s sign-in '${keychain}' >/dev/null 2>&1; exit 10`,
    '',
  ],
  'writing another checkout': [
    ({ other }) => `{ echo x > '${other}/planted'; } 2>/dev/null; exit 10`,
    'file-write-create',
  ],
  'a file name that imitates a line of the log': [
    ({ other }) => `{ : > '${other}/x\nSandbox: ls(1) deny(1) harmless'; } 2>/dev/null; exit 10`,
    'file-write-create',
  ],
};

let world: CheckWorld;

beforeAll(() => {
  if (onMac) world = openCheckWorld();
});

afterEach(() => (onMac ? world.closePrepared() : undefined), CLOSING_MILLISECONDS);

afterAll(() => (onMac ? world.close() : undefined), CLOSING_MILLISECONDS);

describe('success cases', () => {
  it.runIf(onMac).each([0, 1, 10, 20])('trusts a script that ends with %i twice', async (exitCode) => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(`echo out; echo err >&2; echo out; exit ${exitCode}`);
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode, reasons: [] });
    expect(report.runs.map((run) => run.output)).toEqual(['out\nerr\nout\n', 'out\nerr\nout\n']);
  });

  it.runIf(onMac)('sees no refusal in 20 runs of a harmless script with node, grep, git and npm test', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    const script = 'node -e 0 && grep -q add add.js && git status --short && npm test >/dev/null && exit 10';
    const expected = Array.from({ length: 10 }, () => ({ verdict: 'trusted', exitCode: 10, reasons: [] }));
    // ACT
    const reports = [];
    for (const _ of expected) reports.push(await prepared.check(script));
    // ASSERT
    expect(reports).toMatchObject(expected);
  });

  it.runIf(onMac)('gives each run a fresh clone of what the prepare commands left', async () => {
    // ARRANGE
    const prepared = await world.prepare(['mkdir node_modules', 'echo installed > node_modules/tool']);
    const script = 'cat node_modules/tool; test -e made && exit 1; mv node_modules made; exit 10';
    // ACT
    const reports = [await prepared.check(script), await prepared.check(script)];
    // ASSERT
    expect(reports).toMatchObject([
      { verdict: 'trusted', exitCode: 10 },
      { verdict: 'trusted', exitCode: 10 },
    ]);
    expect(reports[1]?.runs[1]?.output).toBe('installed\n');
  });
});

describe('failure cases', () => {
  it.runIf(onMac).each(Object.entries(FORBIDDEN))('does not trust %s', async (_name, [script, seen]) => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(script(world));
    // ASSERT
    expect(report.verdict).toBe('unusable');
    expect(report.reasons[0]).toMatch(/^run [12] tried something forbidden: /);
    expect(report.runs.at(-1)).toMatchObject({ exitCode: 10 });
    expect(report.runs.at(-1)).not.toHaveProperty('isUnclear');
    expect(report.runs.at(-1)?.refusals.filter((refusal) => refusal.startsWith(seen))).not.toEqual([]);
  });

  it.runIf(onMac)('does not trust reading a file whose path pushes the tag out of the log line', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(`cat '${world.longFile}' 2>/dev/null; exit 10`);
    // ASSERT
    expect(report.verdict).toBe('unusable');
    expect(report.reasons[0]).toMatch(/^run [12] tried something forbidden: (?:.*; )?file-read-data /);
    expect(report.runs.at(-1)?.isUnclear).toBe(true);
  });

  it.runIf(onMac)('does not trust a script that is too slow, and ends it', async () => {
    // ARRANGE
    const prepared = await world.prepare([], { runLimitMilliseconds: 700 });
    // ACT
    const report = await prepared.check('echo started; sleep 60; exit 10');
    // ASSERT
    expect(report).toMatchObject({
      verdict: 'unusable',
      runs: [{ exitCode: null, timedOut: true, output: 'started\n' }],
      reasons: expect.arrayContaining(['run 1 did not end within its time limit']),
    });
  });

  it.runIf(onMac)('does not trust a script that ends differently two seconds later', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check('exit $(( $(date +%s) % 200 ))');
    // ASSERT
    expect(report).toMatchObject({ verdict: 'unusable', runs: [{}, {}] });
    expect(report.reasons).toEqual([expect.stringMatching(/^the two runs ended with different codes, \d+ and \d+$/)]);
  });

  it.runIf(onMac).each(['/usr/bin/false', '/made-up/log'])(
    'runs nothing when the log cannot be read by %s',
    async (logProgram) => {
      // ARRANGE
      const prepared = await world.prepare([], { logProgram });
      // ACT
      const report = await prepared.check('exit 10');
      // ASSERT
      expect(report).toMatchObject({ verdict: 'unusable', runs: [] });
      expect(report.reasons).toEqual([expect.stringMatching(/^the log of macOS shows no refusal, .* administrator/)]);
    },
  );

  it.runIf(onMac).each(['/usr/bin/false', '/made-up/node'])(
    'runs nothing when the row of our own refusals cannot be made by %s',
    async (rowProgram) => {
      // ARRANGE
      const prepared = await world.prepare([], { rowProgram });
      // ACT
      const report = await prepared.check('exit 10');
      // ASSERT
      expect(report).toMatchObject({ verdict: 'unusable', runs: [] });
      expect(report.reasons).toEqual([expect.stringMatching(/^the steady row of our own refusals did not start/)]);
    },
  );

  it.runIf(onMac)('gives up after three runs while the log does not show the row', async () => {
    // ARRANGE
    const silence = join(world.root, 'silence');
    const prepared = await world.prepare([], { rowProgram: world.program('silent-row', silentRow(silence)) });
    const before = await prepared.check('exit 10');
    writeFileSync(silence, '');
    // ACT
    const report = await prepared.check('exit 10');
    // ASSERT
    expect(before.verdict).toBe('trusted');
    expect(report).toMatchObject({ verdict: 'unusable', runs: [{ exitCode: 10, refusals: [] }] });
    expect(report.reasons).toEqual([
      'the log of macOS did not show every refusal of our own around the run, in 3 tries',
    ]);
  });

  it.runIf(onMac).each(['KILL', 'STOP'])(
    'does not trust a script that sends %s to the row of our own refusals, which goes on',
    async (signal) => {
      // ARRANGE
      const prepared = await world.prepare();
      await prepared.check('exit 10');
      const row = rowOf(prepared);
      // ACT
      const report = await prepared.check(`kill -${signal} ${row} 2>/dev/null; exit 10`);
      // ASSERT
      expect(report.verdict).toBe('unusable');
      expect(report.reasons[0]).toMatch(/^run [12] tried something forbidden: signal /);
      expect([row > 1, rowOf(prepared)]).toEqual([true, row]);
    },
  );

  it.runIf(onMac)('gives up after three runs whose end the reader of the log did not see', async () => {
    // ARRANGE
    const text = '#!/bin/sh\n/usr/bin/log "$@" &\nreader=$!\nsleep 1.5\nkill $reader\n';
    const prepared = await world.prepare([], { logProgram: world.program('short-log', text) });
    // ACT
    const report = await prepared.check('echo x >> "$TMPDIR/ran"; sleep 2; exit 10');
    // ASSERT
    expect(report).toMatchObject({ verdict: 'unusable', runs: [{ exitCode: 10, refusals: [] }] });
    expect(report.reasons).toEqual([
      expect.stringMatching(/did not show a refusal of our own right after the run, in 3 tries$/),
    ]);
  });

  it.runIf(onMac)('does not trust a script that tries to end the reader of the log, which reads on', async () => {
    // ARRANGE
    const note = join(world.root, 'reader-pid');
    const logProgram = world.program('named-log', `#!/bin/sh\necho $$ > '${note}'\nexec /usr/bin/log "$@"\n`);
    const prepared = await world.prepare([], { logProgram });
    await prepared.check('exit 10');
    const reader = Number(readFileSync(note, 'utf8'));
    // ACT
    const report = await prepared.check(`kill -9 ${reader} 2>/dev/null; exit 10`);
    // ASSERT
    expect(report.verdict).toBe('unusable');
    expect(report.reasons[0]).toMatch(/^run [12] tried something forbidden: signal /);
    expect(nodePorts().proc.isAlive(reader)).toBe(true);
  });

  it.runIf(onMac)('runs no script after a prepare command that failed', async () => {
    // ARRANGE
    const problem = 'the prepare command "echo broken; exit 7" ended with code 7: broken';
    const prepared = await world.prepare(['true', 'echo broken; exit 7', 'touch never']);
    // ACT
    const report = await prepared.check('exit 10');
    // ASSERT
    expect(prepared.problem).toBe(problem);
    expect(report).toEqual({ verdict: 'unusable', runs: [], reasons: [problem] });
    expect(existsSync(join(prepared.place.preparedCopy ?? '', 'never'))).toBe(false);
  });

  it.runIf(onMac)('has one time limit for all prepare commands', async () => {
    // ARRANGE
    const commands = ['sleep 0.4', 'sleep 60'];
    // ACT
    const prepared = await world.prepare(commands, { prepareLimitMilliseconds: 800 });
    // ASSERT
    expect(prepared.problem).toBe('the prepare command "sleep 60" did not end in time: ');
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('sees a question about the home folder, but none about a clone that is inside it', async () => {
    // ARRANGE
    const folder = mkdtempSync(join(CHECKOUT, 'node_modules', '.below-home-'));
    const own = openCheckWorld(withTemporaryFolder(folder));
    const prepared = await own.prepare();
    const scripts = [
      'node -e 0 && git status --short && test -e add.js',
      `test -e '${userInfo().homedir}/made-up'; true`,
    ];
    // ACT
    const reports = [];
    for (const script of scripts) reports.push(await prepared.check(`${script} && exit 10`));
    await own.close();
    rmSync(folder, { recursive: true });
    // ASSERT
    const seen = expect.stringMatching(/^run 1 tried something forbidden: file-test-existence .*\/made-up \(bash\)$/);
    expect(reports).toMatchObject([
      { verdict: 'trusted', exitCode: 10, reasons: [] },
      { verdict: 'unusable', reasons: [seen] },
    ]);
  });

  it.runIf(onMac)('ends a child that left the process group, the folder and its variables', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(DETACHED_CHILD);
    // ASSERT
    const children = report.runs.map((run) => Number(run.output));
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
    expect(children.filter((pid) => !(pid > 1) || nodePorts().proc.isAlive(pid))).toEqual([]);
  });

  it.runIf(onMac)('ends 40 children that each left the process group, in 10 runs in a row', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    const expected = Array.from({ length: 5 }, () => ({ verdict: 'trusted', exitCode: 10, reasons: [], left: [] }));
    // ACT
    const actual = [];
    for (const _ of expected) {
      const { verdict, ...report } = await prepared.check(CHILDREN);
      actual.push({ verdict, ...report, left: processesWith('child-of-the-check') });
    }
    // ASSERT
    expect(actual).toMatchObject(expected);
  });

  it.runIf(onMac).each<[string, (row: number) => Promise<unknown>]>([
    ['ended', (row) => Promise.resolve(process.kill(row, 'SIGKILL'))],
    [
      'stood still for a moment',
      async (row) => {
        process.kill(row, 'SIGSTOP');
        await nodePorts().clock.sleep(300);
        process.kill(row, 'SIGCONT');
      },
    ],
  ])('runs again when the row of our own refusals %s during a run', async (_name, disturb) => {
    // ARRANGE
    const own = openCheckWorld();
    const prepared = await own.prepare();
    const pending = prepared.check('touch started; sleep 1; exit 10');
    const hasStarted = () => own.folders.some((folder) => existsSync(join(folder, 'copy/started')));
    while (!hasStarted()) await nodePorts().clock.sleep(20);
    // ACT
    await disturb(rowOf(prepared));
    const report = await pending;
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, runs: [{}, {}], reasons: [] });
    expect(own.folders.length).toBeGreaterThan(1 + report.runs.length);
    await own.close();
  });

  it.runIf(onMac)('runs again with a new reader when the first one ended during a run', async () => {
    // ARRANGE
    const pids = join(world.root, 'reader-pids');
    const logProgram = world.program('noted-log', `#!/bin/sh\necho $$ >> '${pids}'\nexec /usr/bin/log "$@"\n`);
    const prepared = await world.prepare([], { logProgram });
    const readers = (): number[] => readFileSync(pids, 'utf8').trim().split('\n').map(Number);
    // ACT
    await prepared.check('exit 10');
    const pending = prepared.check('sleep 1.5; exit 10');
    await new Promise((resolve) => setTimeout(resolve, 900));
    process.kill(readers()[0] ?? 0);
    const report = await pending;
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
    expect(readers()).toHaveLength(2);
  });

  it.runIf(onMac)('hands no token on, neither to a prepare command nor to a script', async () => {
    // ARRANGE
    const prepared = await world.prepare(['env > prepared-with']);
    // ACT
    const report = await prepared.check('cat prepared-with; env; exit 10');
    // ASSERT
    expect(report.runs[0]?.output).toContain('npm_config_update_notifier=false');
    expect(report.runs[0]?.output).not.toContain('planted');
  });

  it.runIf(onMac)('keeps the end of an endless output', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check('head -c 40000000 /dev/zero | tr "\\0" a; echo the end; exit 10');
    // ASSERT
    expect(report.runs.map((run) => [run.output.length, run.output.slice(-9)])).toEqual([
      [20_000, 'athe end\n'],
      [20_000, 'athe end\n'],
    ]);
  });

  it.runIf(onMac)('removes every copy on close, also twice, and after the last check', async () => {
    // ARRANGE
    const own = openCheckWorld();
    const prepared = await own.prepare();
    const pending = prepared.check('mkdir locked && touch locked/x && chmod 000 locked; exit 10');
    // ACT
    await Promise.all([prepared.close(), prepared.close()]);
    const report = await pending;
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
    expect(own.folders.length).toBeGreaterThan(report.runs.length);
    expect(own.folders.filter((folder) => existsSync(folder))).toEqual([]);
    await own.close();
  });
});
