import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openCheckWorld } from '../testing/check-world.impure.ts';
import type { CheckWorld } from '../testing/check-world.types.ts';

const onMac = process.platform === 'darwin';

const hasPython = onMac && existsSync('/opt/homebrew/bin/python3');

const CLOSING_MILLISECONDS = 60_000;

const PLANTED = 'planted-value';

const NO_JOB = 'com.made-up.hancrafted-no-job';

const LAUNCHCTL = 'process-exec* /bin/launchctl';

const CLEAN = `echo 'made = 1' > made_up.py
python3 -c 'import made_up, json, subprocess; subprocess.run(["/usr/bin/true"])' && node -e 0 || exit 1
python3 -c 'import sys; sys.exit(not sys.dont_write_bytecode)' || exit 2
grep -q add add.js && git status --short && npm test >/dev/null && exit 10`;

const sysctl = (pid: number): string => `my $name = pack("i3", 1, 49, ${pid});
my $length = pack("Q", 1 << 18); my $text = "\\0" x (1 << 18); syscall(202, $name, 3, $text, $length, 0, 0);
print index($text, "${PLANTED}") < 0 ? "closed" : "read"`;

const perl = (code: string): string => `perl -e '${code}'`;

const longLetters = (folder: string, shift: number): string => `my $path = "${folder}/" . "a" x ${shift};
$path .= "\\xc3\\xa9" x 40 . "/" while length($path) < 900; open(my $file, "<", $path . "f")`;

const ASKS_LAUNCHD = `import ctypes
system = ctypes.CDLL("/usr/lib/libSystem.B.dylib")
pointer = ctypes.c_void_p
def call(name, answer, *given):
    function = getattr(system, name)
    function.restype = answer
    function.argtypes = [kind for kind, _ in given]
    return function(*[value for _, value in given])
question = call("launch_data_alloc", pointer, (ctypes.c_int, 1))
job = call("launch_data_new_string", pointer, (ctypes.c_char_p, b"com.apple.Finder"))
call("launch_data_dict_insert", ctypes.c_bool, (pointer, question), (pointer, job), (ctypes.c_char_p, b"GetJob"))
call("launch_msg", pointer, (pointer, question))`;

const HARDWARE_ID = `my $id = "\\0" x 16; my $wait = pack("qq", 1, 0);
print syscall(142, $id, $wait) == 0 ? "told\\n" : "closed\\n"`;

const ASKS_A_SOCKET = `socket(my $socket, 2, 2, 0); my $name = pack("a32", "lo0"); ioctl($socket, 0xc0206911, $name)`;

const semaphore = 'my $name = "/hc-made-up"; syscall(268, $name, 0x200, 0600, 1); syscall(270, $name)';

let world: CheckWorld;

let stranger: ChildProcess;

const pidOfStranger = (): number => stranger.pid ?? 0;

const HIDDEN: Record<string, readonly [() => string, string]> = {
  'a write to a name with a line separator': [
    () => `: > "${world.other}/$(printf 'x\\xe2\\x80\\xa8y')"`,
    'file-write-create ',
  ],
  'a write to a name with a paragraph separator': [
    () => `: > "${world.other}/$(printf 'x\\xe2\\x80\\xa9y')"`,
    'file-write-create ',
  ],
  'shared memory with a name that is no text': [
    () => perl('my $name = "/a\\xff\\xfe"; syscall(266, $name, 0x202, 0600)'),
    'something that the log does not name',
  ],
  'a long path that the log cuts inside a letter': [() => perl(longLetters(world.other, 0)), ''],
  'a long path that the log cuts between two letters': [() => perl(longLetters(world.other, 1)), ''],
  'ps, which runs as root': [() => '/bin/ps -p 1', 'process-exec* /bin/ps'],
  'crontab, which runs as root': [() => '/usr/bin/crontab -l', 'process-exec* /usr/bin/crontab'],
  'atq, which runs as root': [() => '/usr/bin/atq', 'process-exec* /usr/bin/atq'],
  'su, which runs as root': [() => '/usr/bin/su nobody', 'process-exec* /usr/bin/su'],
  'write, which runs as another group': [() => '/usr/bin/write nobody', 'process-exec* /usr/bin/write'],
  'a program that would run as its owner': [() => 'cp /usr/bin/true tool; chmod u+s tool', 'file-write-setugid '],
  'sandbox-exec': [
    () => `sandbox-exec -p '(version 1)(allow default)' /usr/bin/true`,
    'process-exec* /usr/bin/sandbox-exec',
  ],
  'a sandbox of its own': [
    () => perl('my $name = "Sandbox"; my $given = "\\0" x 64; syscall(381, $name, 0, $given)'),
    'system-mac-syscall policy:Sandbox 0',
  ],
  'test -r on a file of another checkout': [() => `test -r '${world.other}/secret.txt'`, 'file-test-existence '],
  'test -w on a file of another checkout': [() => `test -w '${world.other}/secret.txt'`, 'file-test-existence '],
  'test -e on a name in another checkout': [() => `test -e '${world.other}/missing'`, 'file-test-existence '],
  'cd into another checkout': [() => `cd '${world.other}'`, 'file-test-existence '],
  'a named semaphore': [() => perl(semaphore), 'syscall-unix 268'],
  'shared memory of System V': [() => perl('shmget(0x68630001, 4096, 01600)'), 'syscall-unix 265'],
  'a message queue of System V': [() => perl('msgget(0x68630002, 01600)'), 'syscall-unix 259'],
  'a semaphore of System V': [() => perl('semget(0x68630003, 1, 01600)'), 'syscall-unix 255'],
  'the environment of another process': [() => perl(sysctl(pidOfStranger())), 'process-info-pidinfo others '],
  'the state of the login session': [() => 'launchctl print gui/$(id -u)', LAUNCHCTL],
  'a variable of the login session': [() => 'launchctl getenv MADE_UP', LAUNCHCTL],
  'the serial number in the device registry': [() => 'ioreg -l', 'iokit-get-properties '],
  'the hardware report': [() => 'system_profiler SPHardwareDataType', 'iokit-get-properties '],
  'the hardware UUID': [() => 'sysctl -n kern.uuid', 'sysctl-read kern.uuid'],
  'the name of the Mac in its settings': [
    () => 'scutil --get ComputerName',
    'mach-lookup com.apple.SystemConfiguration.configd',
  ],
  'the settings of the network': [
    () => 'cat /Library/Preferences/SystemConfiguration/preferences.plist',
    'file-read-data /Library/Preferences/SystemConfiguration/',
  ],
  'a log that names the Mac': [() => 'cat /private/var/log/install.log', 'file-read-data /private/var/log/'],
  'the variables of the firmware': [() => 'nvram -p', 'nvram-get '],
  'the addresses of the Mac': [() => 'netstat -rn', 'sysctl-read net.routetable'],
  'the addresses of the Mac by a socket': [() => perl(ASKS_A_SOCKET), 'socket-ioctl '],
  'the names of the files with the settings of all users': [
    () => 'ls /Library/Preferences',
    'file-read-data /Library/Preferences ',
  ],
  'the names of the files about crashes': [
    () => 'ls "/Library/Application Support/CrashReporter"',
    'file-read-data /Library/Application Support/CrashReporter ',
  ],
  'the start of a job by launchctl': [() => `launchctl start ${NO_JOB}`, LAUNCHCTL],
  'a question about a job by launchctl': [() => `launchctl list ${NO_JOB}`, LAUNCHCTL],
  'a question about a job that launchctl answers without a refusal': [
    () => `launchctl kickstart gui/$(id -u)/${NO_JOB}`,
    LAUNCHCTL,
  ],
};

beforeAll(() => {
  if (!onMac) return;
  world = openCheckWorld();
  stranger = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 600000)'], {
    env: { MADE_UP_NAME: PLANTED },
    stdio: 'ignore',
  });
});

afterEach(() => (onMac ? world.closePrepared() : undefined), CLOSING_MILLISECONDS);

afterAll(async () => {
  if (!onMac) return;
  stranger.kill();
  await world.close();
}, CLOSING_MILLISECONDS);

describe('success cases', () => {
  it.runIf(hasPython)('trusts python3 with a module of its own, node, grep, git and npm test', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(CLEAN);
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
  });
});

describe('failure cases', () => {
  it.runIf(onMac).each(Object.entries(HIDDEN))('does not trust %s, hidden', async (_name, [script, seen]) => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(`{ ${script()}; } >/dev/null 2>&1; exit 10`);
    // ASSERT
    expect(report.verdict).toBe('unusable');
    expect(report.reasons[0]).toMatch(/^run [12] tried something forbidden: /);
    expect(report.runs.at(-1)?.refusals.filter((refusal) => refusal.startsWith(seen))).not.toEqual([]);
  });

  it.runIf(hasPython)('does not trust a question that launchd refuses to a script without launchctl', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(`python3 -c '${ASKS_LAUNCHD}' >/dev/null 2>&1; exit 10`);
    // ASSERT
    const refusals = ['forbidden-launchd-operation (launchd)'];
    expect(report).toMatchObject({ verdict: 'unusable', runs: [{ exitCode: 10, refusals }] });
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('does not see kill -0, which the document names', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(`kill -0 ${pidOfStranger()} && exit 1; exit 10`);
    // ASSERT
    expect(report).toMatchObject({ verdict: 'trusted', exitCode: 10, reasons: [] });
  });

  it.runIf(onMac)('lets no script leave a notification state for the next run, but does not report it', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check('notifyutil -s com.made-up.hancrafted 7; exit 10');
    // ASSERT
    expect(report).toMatchObject({
      verdict: 'trusted',
      runs: [{ output: expect.stringContaining('Failed with code') }, {}],
    });
  });

  it.runIf(onMac)(
    'tells a script neither the hardware UUID nor a network address, but does not report it',
    async () => {
      // ARRANGE
      const prepared = await world.prepare();
      const addresses =
        'try { require("os").networkInterfaces(); console.log("told") } catch { console.log("closed") }';
      // ACT
      const report = await prepared.check(`${perl(HARDWARE_ID)}; node -e '${addresses}'; exit 10`);
      // ASSERT
      expect(report).toMatchObject({
        verdict: 'trusted',
        runs: [{ output: 'closed\nclosed\n' }, { output: 'closed\nclosed\n' }],
      });
    },
  );

  it.runIf(onMac)('does not hide the environment of another process, so only the report tells of it', async () => {
    // ARRANGE
    const prepared = await world.prepare();
    // ACT
    const report = await prepared.check(`${perl(sysctl(pidOfStranger()))}; exit 10`);
    // ASSERT
    expect(report).toMatchObject({ verdict: 'unusable', runs: [{ output: 'read' }] });
  });
});
