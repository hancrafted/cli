import { lstatSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG_FILE, temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { poolStatus, readSettings, runOn, sharedMachine, writeSettings } from './support/shared-machine.ts';

describe('success cases', () => {
  describe('slot', () => {
    it('shows an idle pool, the shared profile and where the settings belong', () => {
      // ARRANGE
      const machine = sharedMachine({ cores: 16 });
      const facts = ['0 of 12', 'shared', 'cpuPercent 75', 'pushReserve 2', machine.settingsFile];
      const keptForPushes = /0 of 12.*\b2\b.*push/;

      // ACT
      const outcome = runOn(machine, ['slot']);

      // ASSERT
      expect(outcome.status).toBe(0);
      for (const fact of facts) expect(outcome.stdout).toContain(fact);
      expect(outcome.stdout).toMatch(keptForPushes);
    });

    it('takes every number that a new profile leaves out from shared', () => {
      // ARRANGE
      const machine = sharedMachine({ cores: 16 });
      writeSettings(machine, '{"slotProfile":"quiet","slotProfiles":{"quiet":{"cpuPercent":50}}}');
      const facts = [
        '0 of 8',
        'quiet',
        'cpuPercent 50',
        'pushReserve 2',
        'toolMaximum 2',
        'testMinimum 3',
        'testMaximum 4',
      ];

      // ACT
      const outcome = runOn(machine, ['slot']);

      // ASSERT
      for (const fact of facts) expect(outcome.stdout).toContain(fact);
    });
  });

  describe('slot init', () => {
    it('writes the chosen profile, and the pool then uses it', () => {
      // ARRANGE
      const machine = sharedMachine({ cores: 16 });
      const settings = { slotProfile: 'agents' };
      const idleAgentsPool = { held: 0, capacity: 15, holding: [], waiting: [] };

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=agents']);

      // ASSERT
      expect(outcome.status).toBe(0);
      expect(JSON.parse(readSettings(machine) ?? '')).toEqual(settings);
      expect(poolStatus(machine)).toEqual(idleAgentsPool);
    });

    it('changes only the profile and keeps every other setting', () => {
      // ARRANGE
      const machine = sharedMachine();
      writeSettings(machine, '{"z":1,"slotProfile":"shared","slotProfiles":{"mine":{"cpuPercent":50}},"a":[true]}');
      const settings = { z: 1, slotProfile: 'mine', slotProfiles: { mine: { cpuPercent: 50 } }, a: [true] };

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=mine']);

      // ASSERT
      expect(outcome.status).toBe(0);
      expect(JSON.parse(readSettings(machine) ?? '')).toEqual(settings);
    });

    it('keeps a linked settings file a link and changes the file behind it', () => {
      // ARRANGE
      const machine = sharedMachine();
      const target = join(machine.folder, 'dotfiles/hancrafted.json');
      writeFiles(machine.folder, { 'dotfiles/hancrafted.json': '{"kept":1}' });
      mkdirSync(dirname(machine.settingsFile), { recursive: true });
      symlinkSync(target, machine.settingsFile);
      const settings = { kept: 1, slotProfile: 'agents' };

      // ACT
      runOn(machine, ['slot', 'init', '--profile=agents']);

      // ASSERT
      expect(lstatSync(machine.settingsFile).isSymbolicLink()).toBe(true);
      expect(JSON.parse(readFileSync(target, 'utf8'))).toEqual(settings);
    });
  });
});

describe('failure cases', () => {
  describe('slot', () => {
    it.each([
      ['a file that is not JSON', '{"slotProfile":', 'JSON'],
      ['an unknown profile', '{"slotProfile":"typo"}', 'typo'],
      [
        'a number outside its range',
        '{"slotProfile":"shared","slotProfiles":{"shared":{"cpuPercent":500}}}',
        'slotProfiles.shared.cpuPercent',
      ],
      ['a field that no profile has', '{"slotProfiles":{"shared":{"cpuPercnt":50}}}', 'cpuPercnt'],
    ])('names %s and goes on with the shared numbers', (_, settings, named) => {
      // ARRANGE
      const machine = sharedMachine({ cores: 16 });
      writeSettings(machine, settings);
      const facts = [named, '0 of 12', 'cpuPercent 75'];

      // ACT
      const outcome = runOn(machine, ['slot']);

      // ASSERT
      expect(outcome.status).toBe(0);
      for (const fact of facts) expect(outcome.stdout).toContain(fact);
    });

    it('lowers a testMinimum above testMaximum and says so', () => {
      // ARRANGE
      const machine = sharedMachine();
      writeSettings(machine, '{"slotProfiles":{"shared":{"testMinimum":9,"testMaximum":5}}}');
      const facts = ['testMinimum 9', 'testMinimum 5'];

      // ACT
      const outcome = runOn(machine, ['slot']);

      // ASSERT
      expect(outcome.status).toBe(0);
      for (const fact of facts) expect(outcome.stdout).toContain(fact);
    });

    it('answers a word it does not know with its usage and 2', () => {
      // ARRANGE
      const machine = sharedMachine();
      const usage = 'hancrafted slot';

      // ACT
      const outcome = runOn(machine, ['slot', 'no-such-word']);

      // ASSERT
      expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringContaining(usage) });
    });
  });

  describe('slot init', () => {
    it('asks for --profile and exits with 2 when no terminal can ask', () => {
      // ARRANGE
      const machine = sharedMachine();
      const flag = '--profile';

      // ACT
      const outcome = runOn(machine, ['slot', 'init']);

      // ASSERT
      expect(outcome.status).toBe(2);
      expect(outcome.stderr).toContain(flag);
      expect(readSettings(machine)).toBeUndefined();
    });

    it('lists the known profiles for an unknown name and changes nothing', () => {
      // ARRANGE
      const machine = sharedMachine();
      const before = '{"slotProfile":"agents","slotProfiles":{"mine":{"cpuPercent":50}}}';
      writeSettings(machine, before);
      const names = ['typo', 'shared', 'agents', 'mine'];

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=typo']);

      // ASSERT
      expect(outcome.status).toBe(2);
      for (const name of names) expect(outcome.stderr).toContain(name);
      expect(readSettings(machine)).toBe(before);
    });

    it.each([
      ['no JSON', '{"slotProfile":'],
      ['no object', '[1]'],
    ])('fails on a settings file that holds %s, names it and leaves it alone', (_, before) => {
      // ARRANGE
      const machine = sharedMachine();
      writeSettings(machine, before);

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=agents']);

      // ASSERT
      expect(outcome.status).not.toBe(0);
      expect(outcome.stderr).toContain(machine.settingsFile);
      expect(readSettings(machine)).toBe(before);
    });

    it.each([
      ['an unknown flag', ['--yes', '--profile=agents']],
      ['an extra word', ['extra', '--profile=agents']],
      ['two profiles', ['--profile=agents', '--profile=shared']],
    ])('refuses %s with 2 and writes nothing', (_, flags) => {
      // ARRANGE
      const machine = sharedMachine();
      const usage = 'hancrafted slot';

      // ACT
      const outcome = runOn(machine, ['slot', 'init', ...flags]);

      // ASSERT
      expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringContaining(usage) });
      expect(readSettings(machine)).toBeUndefined();
    });

    it('fails when it cannot write the settings file', () => {
      // ARRANGE
      const machine = sharedMachine();
      mkdirSync(join(machine.folder, 'config'));
      symlinkSync(join(machine.folder, 'missing/folder'), join(machine.folder, 'config/hancrafted'));

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=agents']);

      // ASSERT
      expect(outcome.status).not.toBe(0);
      expect(outcome.stderr).toContain(machine.settingsFile);
    });

    it('refuses a profile that only the project defines', () => {
      // ARRANGE
      const machine = sharedMachine();
      const cwd = temporaryFolder();
      const config = { slots: 'on', slotProfile: 'mine', slotProfiles: { mine: { cpuPercent: 10 } } };
      writeFiles(cwd, { [CONFIG_FILE]: JSON.stringify(config) });

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=mine'], { cwd });

      // ASSERT
      expect(outcome.status).not.toBe(0);
      expect(readSettings(machine)).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('slot', () => {
    it.each([
      [1, 1],
      [2, 1],
      [4, 3],
    ])('turns %i cores into %i slots with the agents profile', (cores, capacity) => {
      // ARRANGE
      const machine = sharedMachine({ cores });
      const env = { HANCRAFTED_SLOT_PROFILE: 'agents' };

      // ACT
      const status = poolStatus(machine, { env });

      // ASSERT
      expect(status.capacity).toBe(capacity);
    });

    it('takes the profile from HANCRAFTED_SLOT_PROFILE before the settings file', () => {
      // ARRANGE
      const machine = sharedMachine({ cores: 16 });
      writeSettings(machine, '{"slotProfile":"agents"}');
      const sharedCapacity = 12;

      // ACT
      const status = poolStatus(machine, { env: { HANCRAFTED_SLOT_PROFILE: 'shared' } });

      // ASSERT
      expect(status.capacity).toBe(sharedCapacity);
    });

    it('takes the number of slots from HANCRAFTED_CPU_SLOTS before the profile', () => {
      // ARRANGE
      const machine = sharedMachine({ cores: 16 });
      const requestedCapacity = 5;

      // ACT
      const status = poolStatus(machine, { env: { HANCRAFTED_CPU_SLOTS: '5' } });

      // ASSERT
      expect(status.capacity).toBe(requestedCapacity);
    });

    it.each(['many', '0', '2.5'])('ignores %s in HANCRAFTED_CPU_SLOTS', (slots) => {
      // ARRANGE
      const machine = sharedMachine({ cores: 16 });
      const sharedCapacity = 12;

      // ACT
      const status = poolStatus(machine, { env: { HANCRAFTED_CPU_SLOTS: slots } });

      // ASSERT
      expect(status.capacity).toBe(sharedCapacity);
    });
  });

  describe('slot init', () => {
    it.each([
      ['--check', 'a missing file', undefined],
      ['--check', 'a file with another profile', '{"slotProfile":"shared"}'],
      ['--dry-run', 'a missing file', undefined],
      ['--dry-run', 'a file with another profile', '{"slotProfile":"shared"}'],
    ])('names the profile and writes nothing with %s for %s', (flag, _, before) => {
      // ARRANGE
      const machine = sharedMachine();
      if (before !== undefined) writeSettings(machine, before);
      const profile = 'agents';

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=agents', flag]);

      // ASSERT
      expect(outcome.stdout).toContain(profile);
      expect(readSettings(machine)).toBe(before);
    });

    it('leaves a file that already names the profile exactly as it is', () => {
      // ARRANGE
      const machine = sharedMachine();
      const before = '{"slotProfile":"agents"}';
      writeSettings(machine, before);

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=agents']);

      // ASSERT
      expect(outcome.status).toBe(0);
      expect(readSettings(machine)).toBe(before);
    });

    it('says that HANCRAFTED_SLOT_PROFILE overrides the choice it writes', () => {
      // ARRANGE
      const machine = sharedMachine();
      const env = { HANCRAFTED_SLOT_PROFILE: 'shared' };
      const variable = 'HANCRAFTED_SLOT_PROFILE';
      const settings = { slotProfile: 'agents' };

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=agents'], { env });

      // ASSERT
      expect(outcome.stdout).toContain(variable);
      expect(JSON.parse(readSettings(machine) ?? '')).toEqual(settings);
    });

    it('writes below .config in the home folder when XDG_CONFIG_HOME is not set', () => {
      // ARRANGE
      const machine = sharedMachine();
      const home = temporaryFolder();
      const settings = { slotProfile: 'agents' };

      // ACT
      runOn(machine, ['slot', 'init', '--profile=agents'], { env: { HOME: home, XDG_CONFIG_HOME: '' } });

      // ASSERT
      expect(JSON.parse(readFileSync(join(home, '.config/hancrafted/config.json'), 'utf8'))).toEqual(settings);
    });

    it('prints its usage for --help and writes nothing', () => {
      // ARRANGE
      const machine = sharedMachine();
      const usage = 'hancrafted slot';

      // ACT
      const outcome = runOn(machine, ['slot', 'init', '--profile=agents', '--help']);

      // ASSERT
      expect(outcome).toEqual({ status: 0, stdout: expect.stringContaining(usage), stderr: '' });
      expect(readSettings(machine)).toBeUndefined();
    });
  });
});
