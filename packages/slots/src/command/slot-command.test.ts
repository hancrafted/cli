import { memoryPorts, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createSlotCommand } from '../index.ts';

const FILE = '/config/config.json' as AbsolutePath;
const AGENTS_CHOSEN = '{"slotProfile":"agents"}';
const NUMBERS_AFTER_CPU_PERCENT = 'pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4';
const profiles = [
  { name: 'shared', numbers: `cpuPercent 75, ${NUMBERS_AFTER_CPU_PERCENT}` },
  { name: 'agents', numbers: `cpuPercent 100, ${NUMBERS_AFTER_CPU_PERCENT}` },
];

interface Terminal {
  readonly argv?: readonly string[];
  readonly before?: string;
  readonly after?: string;
}

async function init(answer: string | undefined, { argv = [], before = AGENTS_CHOSEN, after = before }: Terminal = {}) {
  const ports = memoryPorts({ interactive: true, files: { [FILE]: before } });
  const asked: unknown[][] = [];
  const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };
  const command = createSlotCommand(ports, {
    status: () => [],
    file: FILE,
    override: undefined,
    ask: async (...question) => {
      asked.push(question);
      ports.fs.write(FILE, after);
      return answer;
    },
  });
  const code = await command.run(['init', ...argv], io, placeAt('/' as AbsolutePath));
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
      expect(actual.code).toBe('succeeded');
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
      expect(actual.file).toEqual({ kind: 'text', text: AGENTS_CHOSEN });
      expect(actual.code).toBe('succeeded');
    });

    it('asks nothing and refuses when the settings file is broken', async () => {
      // ARRANGE
      const before = '{"slotProfile":';
      // ACT
      const actual = await init('shared', { before });
      // ASSERT
      expect(actual).toEqual({ code: 'invalidCall', asked: [], file: { kind: 'text', text: before } });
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
      expect(actual.code).toBe('succeeded');
    });

    it('refuses an empty --profile without asking', async () => {
      // ARRANGE
      const argv = ['--profile='];
      // ACT
      const actual = await init('shared', { argv });
      // ASSERT
      expect(actual).toEqual({ code: 'invalidCall', asked: [], file: { kind: 'text', text: AGENTS_CHOSEN } });
    });

    it('writes nothing after the question when --check or --dry-run asked for a preview', async () => {
      // ARRANGE
      const flags = ['--check', '--dry-run'];
      // ACT
      const actual = await Promise.all(flags.map((flag) => init('shared', { argv: [flag] })));
      // ASSERT
      expect(actual.map(({ code, file }) => [code, file])).toEqual([
        ['answeredNo', { kind: 'text', text: AGENTS_CHOSEN }],
        ['succeeded', { kind: 'text', text: AGENTS_CHOSEN }],
      ]);
    });

    it('keeps what another program wrote to the file while the question was open', async () => {
      // ARRANGE
      const after = '{"added":1}';
      // ACT
      const actual = await init('shared', { after });
      // ASSERT
      expect(actual.file).toEqual({ kind: 'text', text: '{\n  "added": 1,\n  "slotProfile": "shared"\n}\n' });
    });
  });
});
