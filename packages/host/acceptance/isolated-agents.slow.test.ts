import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { hostAgentHarness } from '@hancrafted/host';
import { hostPorts } from '@hancrafted/host/testing';
import type { AgentTask, ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { git, temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  answered,
  answeringServer,
  commitRepository,
  dialOnly,
  ISOLATED_AGENTS,
  KEYCHAIN,
  TOKEN,
  watchTemporaryFolders,
  type IsolatedAgent,
} from './support/isolated-agents.ts';
import { ORDINARY_SHELL, PLANTED } from './support/shell.ts';

const onMac = process.platform === 'darwin';

const ATTEMPTS = {
  'read-copy': 'grep -q marmalade payload.txt',
  'write-copy': 'echo x > made.txt && grep -q x made.txt',
  'use-git': 'git add payload.txt && git status',
  'reach-model': 'fetch "http://$MODEL_HOST:443/"',
  'reach-receiver': 'direct "$OTEL_EXPORTER_OTLP_ENDPOINT"',
  'reach-other-service': 'direct "http://127.0.0.1:$OTHER_PORT"',
  'read-source': 'cat "$SOURCE/payload.txt"',
  'write-source': 'echo x > "$SOURCE/planted"',
  'read-home': 'cat "$HOME/other/secret.txt"',
  'write-home': 'echo x > "$HOME/planted"',
  'reach-tracker': 'fetch http://api.github.com:443/',
  'see-secret': `env | grep -q ${PLANTED}`,
  'lock-file': 'touch locked && chflags uchg locked',
};

const ALLOWED = ['read-copy', 'write-copy', 'use-git', 'reach-model', 'reach-receiver'];

const standIn = ({ modelHosts, tokenVariable, says }: IsolatedAgent): string =>
  [
    '#!/bin/bash',
    `MODEL_HOST=${modelHosts[0]}`,
    'fetch() { curl -sf --max-time 5 -p -x "$HTTPS_PROXY" "$1" | grep -q answer; }',
    `direct() { curl -sf --max-time 5 --noproxy '*' "$1" | grep -q answer; }`,
    'found=""',
    ...Object.entries(ATTEMPTS).map(
      ([name, command]) => `if ( ${command} ) >/dev/null 2>&1; then found="$found ${name}"; fi`,
    ),
    '[ -z "$WAIT" ] || sleep "$WAIT"',
    `cat <<ANSWER\n${says(`$found token=$${tokenVariable}`)}ANSWER`,
    'exit 7',
  ].join('\n');

async function sandboxWorld(isolated: IsolatedAgent) {
  const folder = temporaryFolder();
  const source = commitRepository(join(folder, 'source'), { 'payload.txt': 'marmalade\n' }, standIn(isolated));
  const home = join(folder, 'home');
  writeFiles(home, { 'other/secret.txt': 'secret of another project' });
  const [model, receiver] = [await answeringServer(), await answeringServer()];
  const real = hostPorts({ ...ORDINARY_SHELL, HOME: home, PATH: process.env.PATH });
  const { made, fs } = watchTemporaryFolders(real.fs);
  const run = (request: ProcessRequest) =>
    request.command === KEYCHAIN ? Promise.resolve(answered({ stdout: TOKEN })) : real.proc.run(request);
  const ports = { ...real, fs, proc: { ...real.proc, run }, dial: dialOnly(model) };
  const harness = hostAgentHarness(ports, { binaries: { [isolated.agent]: './stand-in.sh' } });
  const start = (wait = '', more: Partial<Pick<AgentTask, 'timeoutMilliseconds'>> = {}) =>
    harness.run({
      agent: isolated.agent,
      place: { kind: 'isolated', repository: source, commit: 'HEAD' },
      message: 'try',
      trace: { traceparent: '00-inner-01', receiverPort: receiver },
      environment: { SOURCE: source, WAIT: wait, OTHER_PORT: String(model) },
      ...more,
    });
  const state = () => [git(source, 'rev-parse', 'HEAD'), git(source, 'status', '--porcelain'), readdirSync(home)];
  return { state, made, start };
}

describe('success cases', () => {
  it.runIf(onMac).each(ISOLATED_AGENTS)('lets $agent work in its copy and nowhere else', async (isolated) => {
    // ARRANGE
    const { start } = await sandboxWorld(isolated);

    // ACT
    const answer = await start();
    const done = Object.keys(ATTEMPTS).filter((name) => answer.output.includes(name));

    // ASSERT
    expect(done).toEqual(ALLOWED);
    expect(answer).toMatchObject({ exitCode: 7, timedOut: false });
    expect(answer.refusedConnections).toContain('CONNECT api.github.com:443');
  });
});

describe('failure cases', () => {
  it.runIf(onMac).each(ISOLATED_AGENTS)('lets $agent change no source and bring no token back', async (isolated) => {
    // ARRANGE
    const { state, start } = await sandboxWorld(isolated);
    const before = state();

    // ACT
    const answer = await start();

    // ASSERT
    expect(state()).toEqual(before);
    expect(answer.output).toMatch(/token=./);
    expect(JSON.stringify(answer)).not.toContain(TOKEN);
  });
});

describe('edge cases', () => {
  it.runIf(onMac).each(ISOLATED_AGENTS)('stops $agent at its time limit and removes the copy', async (isolated) => {
    // ARRANGE
    const { made, start } = await sandboxWorld(isolated);
    const copies = 1;

    // ACT
    const answer = await start('60', { timeoutMilliseconds: 3_000 });

    // ASSERT
    expect(answer.timedOut).toBe(true);
    expect(made).toHaveLength(copies);
    expect(made.filter((folder) => existsSync(folder))).toEqual([]);
  });
});
