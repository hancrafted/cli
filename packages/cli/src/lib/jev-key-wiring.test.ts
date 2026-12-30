import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { compose } from './compose.impure.ts';

const cwd = '/project' as AbsolutePath;
const SECURITY = '/usr/bin/security';
const SCORES = '/data/issue/octocat--tools/scores' as AbsolutePath;

const CONFIG = `tracker: { kind: github, repository: octocat/tools }
waiting: needs-triage
states:
  needs-triage: { label: needs-triage, meaning: waits, transitions: [] }
fields:
  type: { meaning: kind, choose: one, values: { bug: { meaning: broken, example: a crash } } }
parts: { labels: { fields: [type], step: 1 } }
writes: { comment: true, labels: true, close: true, description: false }
`;

const SET = {
  codeAt: 'abcdef1',
  bars: { type: 1 },
  keywords: {},
  cases: [
    {
      id: 'case-01',
      ticket: {
        id: '1',
        title: 'It crashes',
        body: 'At the start.',
        open: true,
        labels: ['needs-triage'],
        author: 'maintainer',
        updatedAt: '',
        comments: [],
      },
      expected: { type: { must: ['bug'], may: ['bug'] } },
      source: { url: 'https://github.com/octocat/tools/issues/1', commits: ['abc1234'] },
    },
  ],
};

function answer({ command, args }: ProcessRequest): ProcessResult {
  if (command === SECURITY) return { code: 44, stdout: '', stderr: 'could not be found', milliseconds: 1 };
  const git: Readonly<Record<string, string>> = { 'rev-parse': '/project\n', 'hash-object': `${'f'.repeat(40)}\n` };
  return { code: 0, stdout: git[args[0] ?? ''] ?? '', stderr: '', milliseconds: 1 };
}

async function askJevAfterAScore(platform: string) {
  const ports = memoryPorts({
    platform,
    files: {
      '/project/issue-triage.config.yaml': CONFIG,
      '/project/evals/issue/labels/set.json': JSON.stringify(SET),
      '/project/evals/issue/labels/corrections.json': '[]',
    },
    assets: { 'skills/triage-ticket/references/label-ticket.md': '# Triage' },
    variables: { EVALS_LIVE: '1', EVALS_COPILOT_BIN: './stand-in.sh' },
    respond: answer,
  });
  const told: string[] = [];
  const io = { out: () => undefined, err: (text: string) => void told.push(text), readStdin: async () => '' };
  const issue = compose(ports, cwd).find(({ name }) => name === 'issue');
  await issue?.run(['score', 'labels', '--model', 'm'], io, cwd);
  const result = (ports.fs.list(SCORES) ?? []).find(({ name }) => name.endsWith('.json'))?.name ?? 'no result';
  told.length = 0;
  const before = ports.ran().length;
  const code = await issue?.run(['score', 'labels', '--jev', `${SCORES}/${result}`], io, cwd);
  const asked = ports
    .ran()
    .slice(before)
    .filter(({ command }) => command === SECURITY);
  return { code, err: told.join(''), asked: asked.map(({ args }) => args[args.indexOf('-s') + 1]) };
}

describe('success cases', () => {
  it('asks the keychain of the machine for the key of Jev', async () => {
    // ARRANGE
    const expected = ['hancrafted-requesty'];
    // ACT
    const actual = await askJevAfterAScore('darwin');
    // ASSERT
    expect(actual.asked).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('stops with a usage error when the keychain has no key', async () => {
    // ARRANGE
    const expected = '--jev needs a key of requesty.ai';
    // ACT
    const actual = await askJevAfterAScore('darwin');
    // ASSERT
    expect([actual.code, actual.err]).toEqual([2, expect.stringContaining(expected)]);
  });
});

describe('edge cases', () => {
  it('starts no program for the key on a system without the keychain', async () => {
    // ARRANGE
    const expected = { code: 2, asked: [] };
    // ACT
    const actual = await askJevAfterAScore('linux');
    // ASSERT
    expect(actual).toMatchObject(expected);
  });
});
