import type { AbsolutePath } from '@hancrafted/kernel';
import { hostCheckWorkshop, nodePorts } from '@hancrafted/host';
import { memoryAgentHarness, memoryPorts } from '@hancrafted/host/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceAnswer, evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import { evidenceBlock } from './evidence-comment.pure.ts';
import { investigate } from './investigate.impure.ts';

const onMac = nodePorts().machine.platform === 'darwin';

const TIME_LEFT_MILLISECONDS = 20_000;

const TIME_FOR_TWO_MILLISECONDS = 40_000;

const LONGEST_END_MILLISECONDS = 30_000;

const SLEEPS = { inTheGroup: 'sleep 49031', outsideTheGroup: 'sleep 49032' };

const WITHOUT_END = [
  `/usr/bin/perl -MPOSIX -e 'exit if fork; POSIX::setsid(); exec "${SLEEPS.outsideTheGroup}"'`,
  SLEEPS.inTheGroup,
  'exit 10',
].join('\n');

const TOO_LONG = 'check the evidence: the checks did not end within the 10 minutes of the ticket';

const SOLVED = 'echo it-ran; exit 10';

const ASKS_A_SOCKET = `python3 -c '
import array, fcntl, socket, struct
asked = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
room = array.array("B", bytes(16384))
answer = fcntl.ioctl(asked, 0xC00C6924, struct.pack("=iQ", 16384, room.buffer_info()[0]))
told = room.tobytes()[: struct.unpack("=iQ", answer)[0]]
while told:
    size, family = max(16, told[16]), told[17]
    if family == 2: print(socket.inet_ntoa(told[20:24]))
    if family == 30: print(socket.inet_ntop(30, told[24:40]))
    if family == 18: print(told[24 + told[21] : 24 + told[21] + told[22]].hex(":"))
    told = told[16 + size :]
'`;

const ASKS_FOR_THE_VOLUME = `perl -e '
my $asked = pack("SSLLLLL", 5, 0, 0, 0x80040000, 0, 0, 0); my $folder = "/"; my $told = "\\0" x 64;
syscall(220, $folder, $asked, $told, 64, 0); print join("-", unpack("x4 H8 H4 H4 H4 H12", $told))'`;

const PRINTS_MADE_UP_VALUES = String.raw`printf 'at 192.168.\033[1m77\033[0m.9:443 and 2001:db8::7\342\200\2137/64\n'
printf 'by 0:1c:42:\033[36mab:cd:ef\033[0mup, 00000000-1111-\0002222-3333-444444444444\n'`;

const KINDS = {
  uuid: /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i,
  mac: /(?:[\da-f]{1,2}:){5}[\da-f]{1,2}/i,
  ip4: /(?:\d{1,3}\.){3}\d{1,3}/,
  ip6: /[\da-f]{4}(?::[\da-f]{1,4})*::[\da-f]/i,
};

const kindsIn = (text: string): readonly string[] =>
  Object.entries(KINDS).flatMap(([kind, pattern]) => (pattern.test(text) ? [kind] : []));

const ports = nodePorts();

const hasPython = onMac && ports.fs.read('/opt/homebrew/bin/python3' as AbsolutePath).kind !== 'missing';

let repository = '' as AbsolutePath;

const run = (command: string, ...args: readonly string[]) =>
  ports.proc.run({
    ...{ command, args, cwd: repository, output: 'capture' },
    environment: ports.machine.baseEnvironment({ GIT_CONFIG_GLOBAL: '/dev/null' }, (name) => name.startsWith('GIT_')),
  });

const isRunning = async (command: string): Promise<boolean> => (await run('/usr/bin/pgrep', '-f', command)).code === 0;

const sleeping = () => Promise.all(Object.values(SLEEPS).map(isRunning));

interface Scripts {
  readonly script: string;
  readonly gone?: { readonly quote: string; readonly script: string };
}

function investigated({ script, gone }: Scripts, timeLeft: number) {
  const deadline = ports.clock.now() + timeLeft;
  const config = { ...evidenceDocument(configDocument()), prepare: [] } as unknown as TriageConfig;
  const answer = JSON.stringify(evidenceAnswer({ check: { script, covers: 'the dead link' }, gone }));
  const { assets } = memoryPorts({
    assets: {
      'skills/triage-ticket/references/label-ticket.md': '',
      'packages/issue/assets/prompts/triage-evidence.md': '',
    },
  });
  const given = {
    ...{ assets, config, proc: ports.proc, machine: ports.machine, cwd: repository, agent: 'copilot' as const },
    agentHarness: memoryAgentHarness({ run: () => ({ output: answer }) }),
    checkWorkshop: hostCheckWorkshop(ports),
    spentMilliseconds: () => LIMIT_MILLISECONDS - (deadline - ports.clock.now()),
  };
  return { deadline, result: investigate(given, waitingTicket()) };
}

async function published(script: string) {
  const { judged } = await investigated({ script: `${script}\nexit 10` }, LIMIT_MILLISECONDS).result;
  if (judged.kind !== 'proposed' || judged.finding === undefined) throw new Error('triage proposed no state');
  const { finding } = judged;
  const move = { kind: 'shown' as const, to: finding.state, why: ['the part is on step 1'] };
  const offered = { finding, move, publishable: true, repository: 'octocat/tools' };
  const shown = { names: ports.machine.names(), reason: 1000, quote: 1000, output: 2000, scripts: true };
  const output = 'output' in finding.check ? finding.check.output : '';
  return { result: finding.check.result, output, comment: evidenceBlock(offered, shown) };
}

beforeAll(async () => {
  repository = ports.fs.makeTemporaryDirectory('investigate-');
  ports.fs.write(`${repository}/a.txt` as AbsolutePath, 'a');
  const author = ['-c', 'user.name=a', '-c', 'user.email=a@a.invalid'];
  await run('git', 'init', '--quiet');
  await run('git', 'add', '--all');
  await run('git', ...author, 'commit', '--quiet', '--message', 'first');
});

afterAll(() => ports.fs.remove(repository));

describe('success cases', () => {
  it.runIf(onMac)('trusts a check that ends in the time of its ticket', async () => {
    // ARRANGE
    const expected = { result: 'solved', exitCode: 10, output: 'it-ran\n', reasons: [] };
    // ACT
    const { judged } = await investigated({ script: SOLVED }, LIMIT_MILLISECONDS).result;
    // ASSERT
    expect(judged).toMatchObject({ kind: 'proposed', finding: { check: expected } });
  });
});

describe('failure cases', () => {
  it.runIf(hasPython).each([
    ['the names of files with the settings of all users', 'ls /Library/Preferences | grep -i power'],
    ['the network addresses by a socket', ASKS_A_SOCKET],
  ])('publishes nothing that tells which Mac this is after a check asked for %s', async (_what, script) => {
    // ARRANGE
    const asked = script;
    // ACT
    const { result, comment } = await published(asked);
    // ASSERT
    expect([result, kindsIn(comment)]).toEqual(['unusable', []]);
  });

  it.runIf(onMac)('masks the UUID of the volume, which the sandbox does not refuse', async () => {
    // ARRANGE
    const script = ASKS_FOR_THE_VOLUME;
    // ACT
    const { result, output, comment } = await published(script);
    // ASSERT
    expect([result, kindsIn(output), kindsIn(comment)]).toEqual(['solved', ['uuid'], []]);
    expect(comment).toContain('> <uuid>\n');
  });

  it.runIf(onMac)('masks addresses and a UUID that a script coloured or split', async () => {
    // ARRANGE
    const script = PRINTS_MADE_UP_VALUES;
    // ACT
    const { result, comment } = await published(script);
    // ASSERT
    expect(result).toBe('solved');
    expect(comment).toContain('> at <ip>:443 and <ip>/64\n> by <mac>up, <uuid>\n');
  });

  it.runIf(onMac)('ends every process of a check with the time of its ticket', async () => {
    // ARRANGE
    const { deadline, result } = investigated({ script: WITHOUT_END }, TIME_LEFT_MILLISECONDS);
    // ACT
    const started = await vi.waitUntil(async () => (await sleeping()).every(Boolean), TIME_LEFT_MILLISECONDS);
    const { judged } = await result;
    // ASSERT
    expect(started).toBe(true);
    expect([judged, await sleeping()]).toEqual([{ kind: 'failed', problems: [TOO_LONG] }, [false, false]]);
    expect(ports.clock.now() - deadline).toBeLessThan(LONGEST_END_MILLISECONDS);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('gives the second script only the time that the first one left', async () => {
    // ARRANGE
    const gone = { quote: 'markdown check', script: WITHOUT_END };
    const { deadline, result } = investigated({ script: SOLVED, gone }, TIME_FOR_TWO_MILLISECONDS);
    // ACT
    const { judged } = await result;
    // ASSERT
    expect([judged, await sleeping()]).toEqual([{ kind: 'failed', problems: [TOO_LONG] }, [false, false]]);
    expect(ports.clock.now() - deadline).toBeLessThan(LONGEST_END_MILLISECONDS);
  });
});
