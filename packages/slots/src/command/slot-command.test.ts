import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { createSlotCommand } from '../index.ts';

const FILE = '/config/config.json' as AbsolutePath;
const profiles = [
  { name: 'shared', numbers: 'cpuPercent 75' },
  { name: 'agents', numbers: 'cpuPercent 100' },
];

async function init(answer: string | undefined, argv: readonly string[] = []) {
  const ports = memoryPorts({ interactive: true });
  const asked: unknown[][] = [];
  const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };
  const command = createSlotCommand(ports, {
    status: () => [],
    file: FILE,
    choices: () => ({ kind: 'usable', values: {}, current: 'agents', profiles }),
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
  });
});

describe('edge cases', () => {
  describe('slot init in a terminal', () => {
    it('asks nothing when --profile names the profile', async () => {
      // ARRANGE
      const argv = ['--profile=shared'];
      // ACT
      const actual = await init(undefined, argv);
      // ASSERT
      expect(actual.asked).toEqual([]);
      expect(actual.code).toBe(0);
    });
  });
});
