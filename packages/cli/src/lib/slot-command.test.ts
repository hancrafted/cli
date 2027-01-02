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
const USER_FILE = '/config/hancrafted.config.yaml' as AbsolutePath;
const AGENTS = 'cpuPercent 100, pushReserveSlots 2, maxToolSlots 2, minTestSlots 3, maxTestSlots 4';
const SHARED = 'cpuPercent 75, pushReserveSlots 2, maxToolSlots 2, minTestSlots 3, maxTestSlots 4';
const EXISTING = '# mine\nz: 1\nslots:\n  profile: shared\n  profiles: { mine: { cpuPercent: 50 } }\na: [true]\n';
const AGENTS_CHOSEN = 'slots:\n  profile: agents\n';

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

const refusal = (reason: string) => `slot init: ${USER_FILE}:1: ${reason}; the file is left unchanged\n`;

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
      const ports = memoryPorts({ ...seeded(AGENTS_CHOSEN, { HANCRAFTED_SLOTS: 'on' }), cores: 16 });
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
      expect(actual.file).toBe(AGENTS_CHOSEN);
      expect(actual.out).toBe(`wrote ${USER_FILE}\nslot profile: agents: ${AGENTS}\n`);
      expect(actual.code).toBe('succeeded');
    });

    it('changes slots.profile only, keeping every other key, the order and the comment', async () => {
      // ARRANGE
      const seed = seeded(EXISTING);
      // ACT
      const actual = await slot(['init', '--profile=agents'], seed);
      // ASSERT
      expect(actual.file).toBe(EXISTING.replace('profile: shared', 'profile: agents'));
    });

    it('accepts a profile the user file defines and prints its numbers', async () => {
      // ARRANGE
      const seed = seeded(EXISTING);
      // ACT
      const actual = await slot(['init', '--profile=mine'], seed);
      // ASSERT
      expect(actual.out).toContain(
        'slot profile: mine: cpuPercent 50, pushReserveSlots 2, maxToolSlots 2, minTestSlots 3, maxTestSlots 4',
      );
      expect(actual.code).toBe('succeeded');
    });

    it('keeps a symlinked file a symlink and changes its target, on a real file system', async () => {
      // ARRANGE
      const links = ['../dotfiles/hancrafted.yaml', '../dotfiles/missing/hancrafted.yaml'];
      // ACT
      const actual = await Promise.all(
        links.map((link, index) =>
          inTemporaryConfig(async (folder, ports) => {
            const path = join(folder, 'config', 'hancrafted.config.yaml');
            const target = join(dirname(path), link);
            mkdirSync(dirname(path), { recursive: true });
            mkdirSync(join(folder, 'dotfiles'));
            if (index === 0) writeFileSync(target, 'kept: 1\n');
            symlinkSync(link, path);
            const { code } = await invoke(ports, 'slot', ['init', '--profile=agents']);
            return [code, lstatSync(path).isSymbolicLink(), readlinkSync(path), readFileSync(target, 'utf8')];
          }),
        ),
      );
      // ASSERT
      expect(actual).toEqual([
        ['succeeded', true, links[0], `kept: 1\n${AGENTS_CHOSEN}`],
        ['succeeded', true, links[1], AGENTS_CHOSEN],
      ]);
    });

    it('changes the file the system resolves, through links that are chained, absolute or climb out of a linked folder', async () => {
      // ARRANGE
      const settings = 'kept: 1\n';
      // ACT
      const actual = await inTemporaryConfig(async (folder, ports) => {
        const config = join(folder, 'config');
        const target = join(folder, 'dotfiles/slots.yaml');
        const beside = join(config, 'slots.yaml');
        mkdirSync(config);
        mkdirSync(join(folder, 'dotfiles/linked'), { recursive: true });
        writeFileSync(target, settings);
        writeFileSync(beside, 'unrelated');
        symlinkSync(join(folder, 'dotfiles/linked'), join(config, 'climb'));
        symlinkSync('climb/../slots.yaml', join(config, 'second'));
        symlinkSync(join(config, 'second'), join(config, 'hancrafted.config.yaml'));
        const { code } = await invoke(ports, 'slot', ['init', '--profile=agents']);
        return [code, readFileSync(target, 'utf8'), readFileSync(beside, 'utf8')];
      });
      // ASSERT
      expect(actual).toEqual(['succeeded', `kept: 1\n${AGENTS_CHOSEN}`, 'unrelated']);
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
      const texts = ['slots: [', '[1]', 'slots'];
      // ACT
      const actual = await Promise.all(texts.map((text) => slot(['init', '--profile=agents'], seeded(text))));
      const folder = await slot(['init', '--profile=agents'], { directories: [USER_FILE] });
      // ASSERT
      const broken = [
        'Flow sequence in block collection must be sufficiently indented and end with a ]; repair the YAML',
        'must be a map of keys',
        'must be a map of keys',
      ];
      expect(actual.map((run) => [run.code, run.err, run.file])).toEqual(
        broken.map((reason, index) => ['invalidCall', refusal(reason), texts[index]]),
      );
      expect(folder.err).toBe(refusal('cannot be read (EISDIR)'));
      expect(folder.code).toBe('invalidCall');
    });

    it('stops on a slots section with a fault and changes nothing, also for a preview', async () => {
      // ARRANGE
      const text = 'z: 1\nslots:\n  profiles: { mine: { cpuPercent: 0 } }\n  profile: 3\n';
      // ACT
      const actual = await Promise.all(
        [[], ['--check']].map((flags) => slot(['init', '--profile=agents', ...flags], seeded(text))),
      );
      // ASSERT
      for (const run of actual) {
        expect([run.code, run.file]).toEqual(['invalidCall', text]);
        expect(run.err).toMatch(/^slot init: \S+:3: slots\.profiles\.mine\.cpuPercent .+\n\S+:4: slots\.profile .+\n$/);
      }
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

    it('writes nothing over a change that another program made after the last read', async () => {
      // ARRANGE
      const ports = memoryPorts(seeded(EXISTING));
      const other = `${EXISTING}b: 2\n`;
      const fs = {
        ...ports.fs,
        read: (path: AbsolutePath) => {
          const content = ports.fs.read(path);
          ports.fs.write(USER_FILE, other);
          return content;
        },
      };
      const composed = compose({ ...ports, fs }, cwd).find(({ name }) => name === 'slot');
      ports.fs.write(USER_FILE, EXISTING);
      const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };
      // ACT
      const actual = await composed?.run(['init', '--profile=agents'], io, placeAt(cwd));
      // ASSERT
      expect([actual, ports.fs.read(USER_FILE)]).toEqual(['environmentFailed', { kind: 'text', text: other }]);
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
      const seed = seeded('slots: { profile: shared }');
      // ACT
      const actual = await slot(['init', '--profile=shared'], seed);
      // ASSERT
      expect(actual.out).toBe(
        `${USER_FILE} already names this profile; nothing was changed.\nslot profile: shared: ${SHARED}\n`,
      );
      expect(actual.file).toBe('slots: { profile: shared }');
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
