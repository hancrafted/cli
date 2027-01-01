import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createEvalCommand } from '../index.ts';

const cwd = '/work/repo' as AbsolutePath;
const PROMPTFOO = `${cwd}/node_modules/.bin/promptfoo`;
const CONFIG = `${cwd}/evals/skills/greeter/promptfooconfig.yaml`;
const SHIMS = ['provider.mjs', 'judge.mjs', 'exchange.mjs'];
const SUITE = `
description: greeter
providers:
  - id: hancrafted:provider
    label: fake
    config: { agent: fake }
prompts: ['{{message}}']
tracing: { enabled: true, otlp: { http: { enabled: true } } }
tests: file://cases/*/*.json
`;
const ANSWERED = { code: 0, stdout: 'abc1234\n', stderr: '', milliseconds: 0 };
const NO_SLOTS: SlotPool = {
  acquire: () => Promise.reject(new Error('this run asks for no slot')),
  snapshot: () => ({ bounded: false, capacity: 0, holders: [], waiting: [] }),
};

const grader = { pass: true, score: 1, reason: 'ok', assertion: { type: 'javascript', metric: 'is-polite' } };
const resultGradedBy = (componentResults: readonly object[]): string =>
  JSON.stringify({
    results: {
      results: [
        {
          success: true,
          provider: { label: 'fake' },
          testCase: { description: 'greets', vars: {}, metadata: { id: 'GRT01' } },
          vars: {},
          gradingResult: { pass: true, componentResults },
        },
      ],
    },
  });

const promptfooWriting =
  (result: string): MemorySeed['respond'] =>
  ({ args }, files) => {
    const output = args[args.indexOf('--output') + 1];
    if (args[0] === 'eval' && output !== undefined) files.write(output, result);
    return ANSWERED;
  };

async function evaluate(seed: MemorySeed, denied?: string): Promise<{ outcome: Outcome; err: string }> {
  const ports = memoryPorts({
    files: { [CONFIG]: SUITE, [PROMPTFOO]: '#!/bin/sh' },
    assets: Object.fromEntries(SHIMS.map((name) => [`packages/evals/assets/${name}`, ''])),
    respond: () => ANSWERED,
    ...seed,
  });
  const read: typeof ports.fs.read = (path) =>
    path === denied ? { kind: 'failed', code: 'EACCES' } : ports.fs.read(path);
  let err = '';
  const io: Io = { out: () => undefined, err: (text) => void (err += text), readStdin: async () => '' };
  const agentHarness = hostAgentHarness(ports, { binaries: {} });
  const settings = { live: false };
  const evalPorts = { ...ports, fs: { ...ports.fs, read }, slots: NO_SLOTS, agentHarness };
  const command = createEvalCommand(evalPorts, settings, { suiteFolders: ['evals/skills/'] });
  return { outcome: await command.run(['greeter'], io, placeAt(cwd)), err };
}

describe('success cases', () => {
  it('ends as succeeded when promptfoo passes and its result can be stored', async () => {
    // ARRANGE
    const respond = promptfooWriting(resultGradedBy([grader]));
    // ACT
    const actual = await evaluate({ respond });
    // ASSERT
    expect(actual.outcome).toBe('succeeded');
  });
});

describe('failure cases', () => {
  it('ends as environmentFailed when git is not installed', async () => {
    // ARRANGE
    const respond: MemorySeed['respond'] = ({ command }) => {
      if (command === 'git') throw new Error('spawn git ENOENT');
      return ANSWERED;
    };
    // ACT
    const actual = await evaluate({ respond });
    // ASSERT
    expect(actual.outcome).toBe('environmentFailed');
    expect(actual.err).toContain('spawn git ENOENT');
  });

  it('ends as invalidCall when the config of the suite cannot be read', async () => {
    // ARRANGE
    const denied = CONFIG;
    // ACT
    const actual = await evaluate({}, denied);
    // ASSERT
    expect(actual).toEqual({
      outcome: 'invalidCall',
      err: `cannot read ${CONFIG}; make it a file that you may read\n`,
    });
  });
});

describe('edge cases', () => {
  it('ends as invalidCall when two graders of a case share a name', async () => {
    // ARRANGE
    const respond = promptfooWriting(resultGradedBy([grader, grader]));
    // ACT
    const actual = await evaluate({ respond });
    // ASSERT
    expect(actual.err).toContain('two graders of case greets are both named is-polite');
    expect(actual.outcome).toBe('invalidCall');
  });
});
