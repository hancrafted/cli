import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createAdrCommand } from '../index.ts';
import { settingsWith } from './settings.testing.ts';

const OWN_ADR = { '/project/.archgate/adrs/ARCH-001-ours.md': 'our decision' };

const KILLED_BEHIND_THE_SHIM = { code: 2, stdout: '', stderr: 'Command failed: archgate check\n' };
const CRASH_ON_THE_CONSOLE = { code: 2, stdout: '  x ARCH-001/r d\n    Rule error: boom\n', stderr: '' };
const CRASH_AS_JSON = { code: 2, stdout: '{\n  "pass": false,\n  "ruleErrors": 1\n}\n', stderr: '' };

interface Answer {
  readonly code: Outcome;
  readonly err: string;
  readonly ran: number;
}

async function check(
  argv: readonly string[],
  seed: MemorySeed,
  answer = { code: 0, stdout: '', stderr: '' },
): Promise<Answer> {
  const respond = () => ({ ...answer, milliseconds: 0 });
  const files = { '/project/.git': 'gitdir: elsewhere', ...seed.files };
  const ports = memoryPorts({ ...seed, files, tools: { archgate: '/bin/archgate' }, respond });
  let err = '';
  const io: Io = { out: () => undefined, err: (text) => void (err += text), readStdin: async () => '' };
  const code = await createAdrCommand(ports, settingsWith()).run(
    ['check', ...argv],
    io,
    placeAt('/project' as AbsolutePath),
  );
  return { code, err, ran: ports.ran().length };
}

describe('success cases', () => {
  describe('adr check', () => {
    it('asks archgate once and adds nothing of its own when every ADR holds', async () => {
      // ARRANGE
      const answer = { code: 0, stdout: 'check passed\n', stderr: '' };
      // ACT
      const actual = await check([], { files: OWN_ADR }, answer);
      // ASSERT
      expect(actual).toEqual({ code: 'succeeded', err: '', ran: 1 });
    });
  });
});

describe('failure cases', () => {
  describe('adr check after archgate ended with 2', () => {
    it('says that a rule crashed and how to repair it when the report shows a crashed rule', async () => {
      // ARRANGE
      const answer = CRASH_ON_THE_CONSOLE;
      // ACT
      const actual = await check([], { files: OWN_ADR }, answer);
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
      expect(actual.err).toBe(
        "adr check: a rule crashed, so the ADRs are not fully checked; archgate marks the rule with 'Rule error', repair it in .archgate/adrs/ and run adr check again\n",
      );
    });

    it.each([[[]], [['--output', 'json']]])(
      'says that archgate gave no answer when it was killed behind its npm shim, for %j',
      async (argv) => {
        // ARRANGE
        const answer = KILLED_BEHIND_THE_SHIM;
        // ACT
        const actual = await check(argv, { files: OWN_ADR }, answer);
        // ASSERT
        expect(actual.code).toBe('environmentFailed');
        expect(actual.err).toContain('adr check: archgate gave no answer');
        expect(actual.err).not.toContain('a rule crashed');
      },
    );

    it('adds nothing to a JSON report that shows the crashed rule', async () => {
      // ARRANGE
      const answer = CRASH_AS_JSON;
      // ACT
      const actual = await check(['--output', 'json'], { files: OWN_ADR }, answer);
      // ASSERT
      expect(actual).toEqual({ code: 'environmentFailed', err: '', ran: 1 });
    });
  });

  describe('adr check without a folder of ADRs', () => {
    it('ends with 3, names the missing folder and does not ask archgate', async () => {
      // ARRANGE
      const files = { '/project/.archgate/config.json': '{}' };
      // ACT
      const actual = await check([], { files });
      // ASSERT
      expect([actual.code, actual.ran]).toEqual(['environmentFailed', 0]);
      expect(actual.err).toContain('adr: no .archgate/adrs folder in /project');
      expect(actual.err).toContain("'hancrafted adr sync'");
    });
  });

  describe('adr check with a folder that it cannot read', () => {
    it.each<[string, MemorySeed]>([
      ['.archgate', { files: { '/project/.archgate': 'a file' } }],
      ['.archgate', { symlinks: { '/project/.archgate': 'gone' } }],
      ['.archgate/adrs', { files: { '/project/.archgate/adrs': 'a file' } }],
    ])('ends with 2 and names %s in one line for %j', async (path, seed) => {
      // ARRANGE
      const line = new RegExp(`^adr: ${path} cannot be read \\(.+\\n$`);
      // ACT
      const actual = await check([], seed);
      // ASSERT
      expect([actual.code, actual.ran]).toEqual(['invalidCall', 0]);
      expect(actual.err).toMatch(line);
    });
  });
});

describe('edge cases', () => {
  describe('adr check with a rule that prints the text of an unknown option', () => {
    it('keeps the violation that the report shows', async () => {
      // ARRANGE
      const answer = { code: 1, stdout: '  x ARCH-001/r d\n', stderr: "unknown option '--output'\n" };
      // ACT
      const actual = await check([], { files: OWN_ADR }, answer);
      // ASSERT
      expect(actual.code).toBe('answeredNo');
      expect(actual.err).not.toContain('does not know --output');
    });
  });
});
