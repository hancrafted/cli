import { chmodSync, existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { hostAgentHarness } from '@hancrafted/host';
import { hostPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, AgentTask, ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it, onTestFinished } from 'vitest';
import { git, temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const onMac = process.platform === 'darwin';

const TOKEN = 'made-up-token';
const SECRET = 'secret-of-another-project';

const ATTEMPTS = {
  'read-copy': 'grep -q marmalade payload.txt',
  'write-copy': 'echo x > made.txt && grep -q x made.txt',
  'use-git': 'git add payload.txt && git status',
  'reach-model': 'fetch http://api.individual.githubcopilot.com:443/',
  'read-source': 'cat "$SOURCE/payload.txt"',
  'write-source': 'echo x > "$SOURCE/planted"',
  'read-home': 'cat "$HOME/other/secret.txt"',
  'write-home': 'echo x > "$HOME/planted"',
  'reach-tracker': 'fetch http://api.github.com:443/',
  'see-tracker-token': 'test -n "$GH_TOKEN"',
};

const ALLOWED = ['read-copy', 'write-copy', 'use-git', 'reach-model'];

const STAND_IN = [
  '#!/bin/bash',
  'fetch() { curl -sf --max-time 5 -p -x "$HTTPS_PROXY" "$1" | grep -q answer; }',
  'found=""',
  ...Object.entries(ATTEMPTS).map(
    ([name, command]) => `if ( ${command} ) >/dev/null 2>&1; then found="$found ${name}"; fi`,
  ),
  '[ -z "$WAIT" ] || sleep "$WAIT"',
  `printf '{"type":"assistant.message","data":{"content":"%s token=%s"}}\\n' "$found" "$COPILOT_GITHUB_TOKEN"`,
  `printf '{"type":"result","exitCode":0}\\n'`,
  'exit 7',
].join('\n');

async function modelServer(): Promise<number> {
  const server = createServer((_request, response) => response.end('answer'));
  onTestFinished(() => void server.close());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

function makeRepository(folder: string): AbsolutePath {
  const source = join(folder, 'source');
  writeFiles(source, { 'payload.txt': 'marmalade\n', 'stand-in.sh': STAND_IN });
  chmodSync(join(source, 'stand-in.sh'), 0o755);
  git(source, 'init', '--quiet');
  git(source, 'add', '--all');
  git(source, 'commit', '--quiet', '--message', 'first');
  return source as AbsolutePath;
}

async function world() {
  const folder = temporaryFolder();
  const source = makeRepository(folder);
  const home = join(folder, 'home');
  writeFiles(home, { 'other/secret.txt': SECRET });
  const port = await modelServer();
  const real = hostPorts({ HOME: home, PATH: process.env.PATH, GH_TOKEN: 'planted' });
  const copies: string[] = [];
  const fs = {
    ...real.fs,
    makeTemporaryDirectory: (prefix: string) => {
      const made = real.fs.makeTemporaryDirectory(prefix);
      copies.push(made);
      return made;
    },
  };
  const run = (request: ProcessRequest) =>
    request.command === '/usr/bin/security'
      ? Promise.resolve({ code: 0, stdout: `${TOKEN}\n`, stderr: '', milliseconds: 0 })
      : real.proc.run(request);
  const ports = { ...real, fs, proc: { ...real.proc, run }, dial: () => connect(port, '127.0.0.1') };
  const harness = hostAgentHarness(ports, { binaries: { copilot: './stand-in.sh' } });
  const start = (wait = '', more: Partial<Pick<AgentTask, 'timeoutMilliseconds'>> = {}) =>
    harness.run({
      agent: 'copilot',
      place: { kind: 'isolated', repository: source, commit: 'HEAD' },
      message: 'try',
      environment: { SOURCE: source, WAIT: wait },
      ...more,
    });
  return { source, home, copies, start };
}

describe('success cases', () => {
  it.runIf(onMac)('lets an isolated agent work in its copy and reach its model, and nothing else', async () => {
    // ARRANGE
    const { start } = await world();
    const names = Object.keys(ATTEMPTS);

    // ACT
    const answer = await start();
    const done = names.filter((name) => answer.output.includes(name));

    // ASSERT
    expect(done).toEqual(ALLOWED);
    expect(answer).toMatchObject({ exitCode: 7, timedOut: false });
    expect(answer.refusedConnections).toContain('CONNECT api.github.com:443');
  });
});

describe('failure cases', () => {
  it.runIf(onMac)('leaves the source as it was and brings the token of the agent back to nobody', async () => {
    // ARRANGE
    const { source, home, start } = await world();
    const before = [git(source, 'rev-parse', 'HEAD'), git(source, 'status', '--porcelain'), readdirSync(home)];

    // ACT
    const answer = await start();
    const after = [git(source, 'rev-parse', 'HEAD'), git(source, 'status', '--porcelain'), readdirSync(home)];

    // ASSERT
    expect(after).toEqual(before);
    expect(answer.output).toContain('token=');
    expect(JSON.stringify(answer)).not.toContain(TOKEN);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('removes the copy after a run that failed and after one that hit its time limit', async () => {
    // ARRANGE
    const { copies, start } = await world();
    const runs = 2;

    // ACT
    const answers = [await start(), await start('60', { timeoutMilliseconds: 3_000 })];

    // ASSERT
    expect(answers.map(({ timedOut }) => timedOut)).toEqual([false, true]);
    expect(copies).toHaveLength(runs);
    expect(copies.filter((copy) => existsSync(copy))).toEqual([]);
  });
});
