import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { compose } from './compose.impure.ts';

const cwd = '/nowhere' as AbsolutePath;
const USER_FILE = '/config/config.json' as AbsolutePath;
const AGENTS = 'cpuPercent 100, pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4';
const SHARED = 'cpuPercent 75, pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4';
const EXISTING = '{"z":1,"slotProfile":"shared","slotProfiles":{"mine":{"cpuPercent":50}},"a":[true]}';

async function invoke(ports: Ports, name: string, argv: readonly string[]) {
  const printed = { out: '', err: '' };
  const io: Io = {
    out: (text) => void (printed.out += text),
    err: (text) => void (printed.err += text),
    readStdin: async () => '',
  };
  const command = compose(ports, cwd).find((candidate) => candidate.name === name);
  const code = await command?.run(argv, io, placeAt(cwd));
  return { code, ...printed };
}

async function slot(argv: readonly string[], seed: MemorySeed = {}) {
  const ports = memoryPorts({ cores: 16, ...seed });
  const run = await invoke(ports, 'slot', argv);
  const file = ports.fs.read(USER_FILE);
  return { ...run, file: file.kind === 'text' ? file.text : undefined };
}

const seeded = (text: string, variables: Record<string, string> = {}): MemorySeed => ({
  files: { [USER_FILE]: text },
  variables,
});

function inTemporaryConfig<T>(body: (folder: string, ports: Ports) => Promise<T>): Promise<T> {
  const folder = mkdtempSync(join(tmpdir(), 'slot-command-'));
  const real = nodePorts();
  const configDirectory = join(folder, 'config') as AbsolutePath;
  const ports = { ...real, machine: { ...real.machine, configDirectory, variables: {}, interactive: false } };
  return body(folder, ports).finally(() => rmSync(folder, { recursive: true, force: true }));
}

describe('success cases', () => {
  describe('slot', () => {
    it('prints what verify --status prints, outside any repository', async () => {
      // ARRANGE
      const ports = memoryPorts({ ...seeded('{"slotProfile":"agents"}', { HANCRAFTED_SLOTS: 'on' }), cores: 16 });
      // ACT
      const [actual, verify] = [await invoke(ports, 'slot', []), await invoke(ports, 'verify', ['--status'])];
      // ASSERT
      expect(actual).toEqual(verify);
      expect(actual.code).toBe('succeeded');
      expect(actual.out).toContain('slot pool: 0 of 15 cpu slots held');
      expect(actual.out).toContain(`slot profile: agents: ${AGENTS}\nslot settings: ${USER_FILE}\n`);
    });
  });

  describe('slot init --profile', () => {
    it('creates the folder and the file and says what it wrote', async () => {
      // ARRANGE
      const argv = ['init', '--profile=agents'];
      // ACT
      const actual = await slot(argv);
      // ASSERT
      expect(actual.file).toBe('{\n  "slotProfile": "agents"\n}\n');
      expect(actual.out).toBe(`wrote ${USER_FILE}\nslot profile: agents: ${AGENTS}\n`);
      expect(actual.code).toBe('succeeded');
    });

    it('changes slotProfile only, keeping every other key, value and the key order', async () => {
      // ARRANGE
      const seed = seeded(EXISTING);
      // ACT
      const actual = await slot(['init', '--profile=agents'], seed);
      // ASSERT
      const expected = { ...JSON.parse(EXISTING), slotProfile: 'agents' };
      expect(actual.file).toBe(`${JSON.stringify(expected, null, 2)}\n`);
    });

    it('accepts a profile the user file defines and prints its numbers', async () => {
      // ARRANGE
      const seed = seeded(EXISTING);
      // ACT
      const actual = await slot(['init', '--profile=mine'], seed);
      // ASSERT
      expect(actual.out).toContain(
        'slot profile: mine: cpuPercent 50, pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4',
      );
      expect(actual.code).toBe('succeeded');
    });

    it('keeps a symlinked file a symlink and changes its target, on a real file system', async () => {
      // ARRANGE
      const links = ['../dotfiles/hancrafted.json', '../dotfiles/missing/hancrafted.json'];
      // ACT
      const actual = await Promise.all(
        links.map((link, index) =>
          inTemporaryConfig(async (folder, ports) => {
            const path = join(folder, 'config', 'config.json');
            const target = join(dirname(path), link);
            mkdirSync(dirname(path), { recursive: true });
            mkdirSync(join(folder, 'dotfiles'));
            if (index === 0) writeFileSync(target, '{"kept":1}');
            symlinkSync(link, path);
            const { code } = await invoke(ports, 'slot', ['init', '--profile=agents']);
            return [
              code,
              lstatSync(path).isSymbolicLink(),
              readlinkSync(path),
              JSON.parse(readFileSync(target, 'utf8')),
            ];
          }),
        ),
      );
      // ASSERT
      expect(actual).toEqual([
        ['succeeded', true, links[0], { kept: 1, slotProfile: 'agents' }],
        ['succeeded', true, links[1], { slotProfile: 'agents' }],
      ]);
    });

    it('changes the file the system resolves, through links that are chained, absolute or climb out of a linked folder', async () => {
      // ARRANGE
      const settings = '{"kept":1}';
      // ACT
      const actual = await inTemporaryConfig(async (folder, ports) => {
        const config = join(folder, 'config');
        const target = join(folder, 'dotfiles/slots.json');
        const beside = join(config, 'slots.json');
        mkdirSync(config);
        mkdirSync(join(folder, 'dotfiles/linked'), { recursive: true });
        writeFileSync(target, settings);
        writeFileSync(beside, 'unrelated');
        symlinkSync(join(folder, 'dotfiles/linked'), join(config, 'climb'));
        symlinkSync('climb/../slots.json', join(config, 'second'));
        symlinkSync(join(config, 'second'), join(config, 'config.json'));
        const { code } = await invoke(ports, 'slot', ['init', '--profile=agents']);
        return [code, JSON.parse(readFileSync(target, 'utf8')), readFileSync(beside, 'utf8')];
      });
      // ASSERT
      expect(actual).toEqual(['succeeded', { kept: 1, slotProfile: 'agents' }, 'unrelated']);
    });
  });
});

describe('failure cases', () => {
  describe('slot init', () => {
    it('names --profile and exits 2 when there is no terminal to ask in', async () => {
      // ARRANGE
      const argv = ['init'];
      // ACT
      const actual = await slot(argv);
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toContain('--profile=<name>');
      expect(actual.file).toBeUndefined();
    });

    it('lists the known names and writes nothing for an unknown name', async () => {
      // ARRANGE
      const seed = seeded(EXISTING);
      // ACT
      const actual = await slot(['init', '--profile=typo'], seed);
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toBe('slot init: "typo" is not a slot profile; known: shared, agents, mine\n');
      expect(actual.file).toBe(EXISTING);
    });

    it('stops on a file it cannot use, names it with the reason and changes nothing', async () => {
      // ARRANGE
      const texts = ['{"slotProfile":', '[1]', 'null'];
      // ACT
      const actual = await Promise.all(texts.map((text) => slot(['init', '--profile=agents'], seeded(text))));
      const folder = await slot(['init', '--profile=agents'], { directories: [USER_FILE] });
      // ASSERT
      expect(actual.map((run) => [run.code, run.err, run.file])).toEqual(
        [
          ['it is not valid JSON', texts[0]],
          ['it is not an object', texts[1]],
          ['it is not an object', texts[2]],
        ].map(([reason, text]) => ['invalidCall', `slot init: ${USER_FILE} is left unchanged: ${reason}\n`, text]),
      );
      expect(folder.err).toBe(`slot init: ${USER_FILE} is left unchanged: it cannot be read (EISDIR)\n`);
      expect(folder.code).toBe('invalidCall');
    });

    it('names the file when it cannot be written', async () => {
      // ARRANGE
      const ports = memoryPorts();
      const fs = {
        ...ports.fs,
        write: () => {
          throw new Error('EACCES: denied');
        },
      };
      // ACT
      const actual = await invoke({ ...ports, fs }, 'slot', ['init', '--profile=agents']);
      // ASSERT
      expect(actual.err).toBe(`slot init: cannot write ${USER_FILE}: EACCES: denied\n`);
      expect(actual.out).toBe('');
      expect(actual.code).toBe('environmentFailed');
    });

    it('answers usage with exit 2 to anything it does not know', async () => {
      // ARRANGE
      const argvs = [
        ['nope'],
        ['--check'],
        ['--profile=agents'],
        ['init', 'extra'],
        ['init', '--yes'],
        ['init', '--profile', 'agents'],
        ['init', '--profile=agents', '--profile=shared'],
        ['init', '--profile=agents', '--check', '--dry-run'],
      ];
      // ACT
      const actual = await Promise.all(argvs.map((argv) => slot(argv)));
      // ASSERT
      for (const run of actual) {
        expect(run).toMatchObject({ code: 'invalidCall', out: '', file: undefined });
        expect(run.err).toContain('usage: hancrafted slot');
      }
    });
  });
});

describe('edge cases', () => {
  describe('slot init', () => {
    it('previews with --check and --dry-run and writes nothing', async () => {
      // ARRANGE
      const flags = ['--check', '--dry-run'];
      // ACT
      const actual = await Promise.all(flags.map((flag) => slot(['init', '--profile=agents', flag], seeded(EXISTING))));
      // ASSERT
      expect(actual.map((run) => [run.code, run.out, run.file])).toEqual(
        [
          ['answeredNo', 'Preview'],
          ['succeeded', 'Dry run'],
        ].map(([outcome, word]) => [
          outcome,
          `would write ${USER_FILE}\nslot profile: agents: ${AGENTS}\n${word}: nothing was changed.\n`,
          EXISTING,
        ]),
      );
    });

    it('says so and writes nothing when the file already names the profile', async () => {
      // ARRANGE
      const seed = seeded('{"slotProfile":"shared"}');
      // ACT
      const actual = await slot(['init', '--profile=shared'], seed);
      // ASSERT
      expect(actual.out).toBe(
        `${USER_FILE} already names this profile; nothing was changed.\nslot profile: shared: ${SHARED}\n`,
      );
      expect(actual.file).toBe('{"slotProfile":"shared"}');
      expect(actual.code).toBe('succeeded');
    });

    it('says that HANCRAFTED_SLOT_PROFILE overrides the file', async () => {
      // ARRANGE
      const seed: MemorySeed = { variables: { HANCRAFTED_SLOT_PROFILE: 'shared' } };
      // ACT
      const actual = await slot(['init', '--profile=agents'], seed);
      // ASSERT
      expect(actual.out).toContain('HANCRAFTED_SLOT_PROFILE is "shared" and overrides the file.\n');
    });

    it('prints usage with --help and exits 0', async () => {
      // ARRANGE
      const argvs = [['--help'], ['-h'], ['init', '--help']];
      // ACT
      const actual = await Promise.all(argvs.map((argv) => slot(argv)));
      // ASSERT
      for (const run of actual) {
        expect(run).toMatchObject({ code: 'succeeded', err: '', file: undefined });
        expect(run.out).toContain('usage: hancrafted slot [init [--profile=<name>] [--check | --dry-run]]');
      }
    });
  });
});
