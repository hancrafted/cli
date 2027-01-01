import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createSlotCommand } from '../index.ts';
import type { SlotCommandSettings } from './slot-command.types.ts';

const FILE = '/config/config.json' as AbsolutePath;
const profiles = [
  { name: 'shared', numbers: 'cpuPercent 75' },
  { name: 'agents', numbers: 'cpuPercent 100' },
];

type Choices = ReturnType<SlotCommandSettings['choices']>;

const usable: Choices = { kind: 'usable', values: {}, current: 'agents', profiles };

interface Terminal {
  readonly argv?: readonly string[];
  readonly before?: Choices;
  readonly after?: Choices;
}

async function init(answer: string | undefined, { argv = [], before = usable, after = before }: Terminal = {}) {
  const ports = memoryPorts({ interactive: true });
  const asked: unknown[][] = [];
  const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };
  const command = createSlotCommand(ports, {
    status: () => [],
    file: FILE,
    choices: () => (asked.length === 0 ? before : after),
    override: undefined,
    ask: async (...question) => {
      asked.push(question);
      return answer;
    },
  });
  const code = await command.run(['init', ...argv], io, '/' as AbsolutePath);
  return { code, asked, file: ports.fs.read(FILE) };
}

describe('success cases', () => {
  describe('slot init in a terminal', () => {
    it('asks with the profiles and the current one, and writes the answer', async () => {
      // ARRANGE
      const answer = 'shared';
      // ACT
      const actual = await init(answer);
      // ASSERT
      expect(actual.asked).toEqual([[profiles, 'agents']]);
      expect(actual.file).toEqual({ kind: 'text', text: '{\n  "slotProfile": "shared"\n}\n' });
      expect(actual.code).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('slot init in a terminal', () => {
    it('changes nothing when the question is cancelled', async () => {
      // ARRANGE
      const cancelled = undefined;
      // ACT
      const actual = await init(cancelled);
      // ASSERT
      expect(actual.file).toEqual({ kind: 'missing' });
      expect(actual.code).toBe(0);
    });

    it('asks nothing and exits 1 when the settings file is broken', async () => {
      // ARRANGE
      const before: Choices = { kind: 'broken', reason: 'it is not valid JSON' };
      // ACT
      const actual = await init('shared', { before });
      // ASSERT
      expect(actual).toEqual({ code: 1, asked: [], file: { kind: 'missing' } });
    });
  });
});

describe('edge cases', () => {
  describe('slot init in a terminal', () => {
    it('asks nothing when --profile names the profile', async () => {
      // ARRANGE
      const argv = ['--profile=shared'];
      // ACT
      const actual = await init(undefined, { argv });
      // ASSERT
      expect(actual.asked).toEqual([]);
      expect(actual.code).toBe(0);
    });

    it('refuses an empty --profile without asking', async () => {
      // ARRANGE
      const argv = ['--profile='];
      // ACT
      const actual = await init('shared', { argv });
      // ASSERT
      expect(actual).toEqual({ code: 2, asked: [], file: { kind: 'missing' } });
    });

    it('writes nothing after the question when --check or --dry-run asked for a preview', async () => {
      // ARRANGE
      const flags = ['--check', '--dry-run'];
      // ACT
      const actual = await Promise.all(flags.map((flag) => init('shared', { argv: [flag] })));
      // ASSERT
      expect(actual.map(({ code, file }) => [code, file.kind])).toEqual([
        [0, 'missing'],
        [0, 'missing'],
      ]);
    });

    it('keeps what another program wrote to the file while the question was open', async () => {
      // ARRANGE
      const after: Choices = { ...usable, values: { added: 1 } };
      // ACT
      const actual = await init('shared', { after });
      // ASSERT
      expect(actual.file).toEqual({ kind: 'text', text: '{\n  "added": 1,\n  "slotProfile": "shared"\n}\n' });
    });
  });
});
