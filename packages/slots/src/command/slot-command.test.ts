import { memoryPorts, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, EditConfig, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createSlotCommand } from '../index.ts';
import type { UserSettings } from '../settings/slot-profile.types.ts';
import { USER_FILE, userSettings, userSlots } from '../settings/user-settings.testing.ts';

const AGENTS_CHOSEN = 'slots.profile: agents\n';
const BROKEN = 'slots: [';
const NUMBERS_AFTER_CPU_PERCENT = 'pushReserveSlots 2, maxToolSlots 2, minTestSlots 3, maxTestSlots 4';
const profiles = [
  { name: 'shared', numbers: `cpuPercent 75, ${NUMBERS_AFTER_CPU_PERCENT}` },
  { name: 'agents', numbers: `cpuPercent 100, ${NUMBERS_AFTER_CPU_PERCENT}` },
];

interface Terminal {
  readonly argv?: readonly string[];
  readonly before?: string;
  readonly after?: string;
  readonly editConfig?: EditConfig;
}

const withLine: EditConfig = (text, key, value) => `${text}${key.join('.')}: ${[value].flat().join(', ')}\n`;

function settingsIn(text: string): UserSettings {
  const kind = text === BROKEN ? 'unreadable' : 'read';
  return userSettings({ text, kind, value: userSlots('agents'), lines: [`${USER_FILE}:1: broken`] });
}

async function init(
  answer: string | undefined,
  { argv = [], before = AGENTS_CHOSEN, after = before, editConfig = withLine }: Terminal = {},
) {
  const ports = memoryPorts({ interactive: true, files: { [USER_FILE]: before } });
  const textOfFile = () => {
    const file = ports.fs.read(USER_FILE);
    return file.kind === 'text' ? file.text : '';
  };
  const asked: unknown[][] = [];
  let err = '';
  const io: Io = { out: () => undefined, err: (text) => void (err += text), readStdin: async () => '' };
  const command = createSlotCommand(ports, {
    status: () => [],
    userSettings: () => settingsIn(textOfFile()),
    editConfig,
    override: undefined,
    ask: async (...question) => {
      asked.push(question);
      ports.fs.write(USER_FILE, after);
      return answer;
    },
  });
  const code = await command.run(['init', ...argv], io, placeAt('/' as AbsolutePath));
  return { code, asked, err, file: textOfFile() };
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
      expect(actual.file).toBe('slots.profile: agents\nslots.profile: shared\n');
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
      expect(actual.file).toBe(AGENTS_CHOSEN);
      expect(actual.code).toBe('succeeded');
    });

    it('asks nothing and refuses when the settings file is broken', async () => {
      // ARRANGE
      const before = BROKEN;
      // ACT
      const actual = await init('shared', { before });
      // ASSERT
      expect(actual).toEqual({
        code: 'invalidCall',
        asked: [],
        err: `slot init: ${USER_FILE}:1: broken; the file is left unchanged\n`,
        file: before,
      });
    });

    it('refuses and changes nothing when the profile cannot be set', async () => {
      // ARRANGE
      const editConfig = () => {
        throw new Error('slots.profile cannot be set behind an alias');
      };
      // ACT
      const actual = await init('shared', { editConfig });
      // ASSERT
      expect(actual).toMatchObject({
        code: 'invalidCall',
        err: `slot init: ${USER_FILE}: slots.profile cannot be set behind an alias. Nothing was changed.\n`,
        file: AGENTS_CHOSEN,
      });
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
      expect(actual).toMatchObject({ code: 'invalidCall', asked: [], file: AGENTS_CHOSEN });
    });

    it('writes nothing after the question when --check or --dry-run asked for a preview', async () => {
      // ARRANGE
      const flags = ['--check', '--dry-run'];
      // ACT
      const actual = await Promise.all(flags.map((flag) => init('shared', { argv: [flag] })));
      // ASSERT
      expect(actual.map(({ code, file }) => [code, file])).toEqual([
        ['answeredNo', AGENTS_CHOSEN],
        ['succeeded', AGENTS_CHOSEN],
      ]);
    });

    it('keeps what another program wrote to the file while the question was open', async () => {
      // ARRANGE
      const after = 'added: 1\n';
      // ACT
      const actual = await init('shared', { after });
      // ASSERT
      expect(actual.file).toBe('added: 1\nslots.profile: shared\n');
    });
  });
});
