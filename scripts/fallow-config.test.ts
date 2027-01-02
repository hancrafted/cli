import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { describeDrift, fallowConfigOf, zonesOf, type FallowConfig, type Zones } from './fallow-config.ts';

const ZONES: Zones = {
  kernel: { files: ['packages/kernel/src/**/*.types.ts', 'packages/kernel/src/index.ts'], mayImport: [] },
  host: { files: ['packages/host/src/**'], mayImport: ['kernel'], mayUseNode: true },
  'slots:test': { files: ['packages/slots/src/**/*.test.ts'], mayImport: ['kernel', 'host', 'slots'] },
  'slots:contract': { files: ['packages/slots/src/contract.ts'], mayImport: ['kernel'], pure: true },
  slots: { files: ['packages/slots/src/**'], mayImport: ['kernel', 'slots:contract'] },
  cli: { files: ['packages/cli/src/**'], mayImport: ['kernel', 'host', 'slots'] },
  tooling: { files: ['scripts/**', 'vitest.config.ts'], mayImport: [] },
};
const PURE_BANS = ['Date', 'Date.now', 'Math.random', 'process.*'];
const PROCESS_BAN = ['process.*'];

const generated = (zones: Zones = ZONES): FallowConfig => fallowConfigOf(zones);
const zoneNames = (config: FallowConfig): string[] => config.boundaries.zones.map((zone) => zone.name);
const allowOf = (config: FallowConfig, from: string): string[] | undefined =>
  config.boundaries.rules.find((rule) => rule.from === from)?.allow;
const calleesOf = (config: FallowConfig, from: string): string[] | undefined =>
  config.boundaries.calls.forbidden.find((call) => call.from === from)?.callee;

describe('success cases', () => {
  describe('zones', () => {
    it('lists the zones of project.zones in order, each pure zone just before its parent', () => {
      // ARRANGE
      const expected = [
        'kernel',
        'host:pure',
        'host',
        'slots:test',
        'slots:contract',
        'slots:pure',
        'slots',
        'cli:pure',
        'cli',
        'tooling',
      ];
      // ACT
      const actual = zoneNames(generated());
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('takes a zone patterns from its files and derives the pure patterns from each deep glob', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const patterns = Object.fromEntries(config.boundaries.zones.map((zone) => [zone.name, zone.patterns]));
      // ASSERT
      expect(patterns['slots']).toEqual(['packages/slots/src/**']);
      expect(patterns['slots:pure']).toEqual(['packages/slots/src/**/*.pure.ts']);
    });

    it('gives no pure zone to a file list, a typed glob or a folder outside every src folder', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const names = zoneNames(config);
      // ASSERT
      expect(names).not.toContain('kernel:pure');
      expect(names).not.toContain('slots:contract:pure');
      expect(names).not.toContain('slots:test:pure');
      expect(names).not.toContain('tooling:pure');
    });

    it('gives a zone below a src folder its own pure zone', () => {
      // ARRANGE
      const zones: Zones = { tool: { files: ['packages/tool/src/packages/rules/**'], mayImport: [] } };
      // ACT
      const actual = zoneNames(generated(zones));
      // ASSERT
      expect(actual).toEqual(['tool:pure', 'tool']);
    });
  });

  describe('rules', () => {
    it('allows the zones mayImport names, each with its pure zone, and no zone itself', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const actual = allowOf(config, 'cli');
      // ASSERT
      expect(actual).toEqual(['kernel', 'host', 'host:pure', 'slots', 'slots:pure', 'cli:pure']);
    });

    it('lets a zone and its pure zone import each other and share every other allowance', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const actual = [allowOf(config, 'slots'), allowOf(config, 'slots:pure')];
      // ASSERT
      expect(actual).toEqual([
        ['kernel', 'slots:contract', 'slots:pure'],
        ['kernel', 'slots:contract', 'slots'],
      ]);
    });

    it('lets a zone that allows nothing import nothing', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const actual = [allowOf(config, 'kernel'), allowOf(config, 'tooling')];
      // ASSERT
      expect(actual).toEqual([[], []]);
    });
  });

  describe('forbidden calls', () => {
    it('forbids Date, Date.now, Math.random and process.* in every pure zone and every file-list zone', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const actual = ['host:pure', 'slots:pure', 'cli:pure', 'slots:contract'].map((from) => calleesOf(config, from));
      // ASSERT
      expect(actual).toEqual([PURE_BANS, PURE_BANS, PURE_BANS, PURE_BANS]);
    });

    it('forbids process.* in a Package zone that is no gate and imports no other package gate', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const actual = calleesOf(config, 'slots');
      // ASSERT
      expect(actual).toEqual(PROCESS_BAN);
    });

    it('leaves a gate, a zone that imports another package gate, and the zones outside a src folder free', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const actual = ['host', 'cli', 'kernel', 'tooling', 'slots:test'].map((from) => calleesOf(config, from));
      // ASSERT
      expect(actual).toEqual([undefined, undefined, undefined, undefined, undefined]);
    });

    it('forbids Date, Date.now, Math.random and process.* in a wildcard gate zone that declares itself pure', () => {
      // ARRANGE
      const zones: Zones = {
        'md:scripts': { files: ['packages/md/skills/*/scripts/**'], mayImport: [], mayUseNode: true, pure: true },
      };
      // ACT
      const config = generated(zones);
      // ASSERT
      expect(calleesOf(config, 'md:scripts')).toEqual(PURE_BANS);
    });

    it('leaves a file-list zone free of bans unless it declares itself pure', () => {
      // ARRANGE
      const zones: Zones = { 'md:list': { files: ['packages/md/src/contract.ts'], mayImport: [] } };
      // ACT
      const config = generated(zones);
      // ASSERT
      expect(calleesOf(config, 'md:list')).toBeUndefined();
    });

    it('bans process.* in a Package zone that imports a gate of its own package', () => {
      // ARRANGE
      const zones: Zones = {
        'md:platform': { files: ['packages/md/src/packages/platform/**'], mayImport: [], mayUseNode: true },
        'md:rules': { files: ['packages/md/src/packages/rules/**'], mayImport: ['md:platform'] },
      };
      // ACT
      const config = generated(zones);
      // ASSERT
      expect([calleesOf(config, 'md:platform'), calleesOf(config, 'md:rules')]).toEqual([undefined, PROCESS_BAN]);
    });
  });

  describe('this repository', () => {
    it('regenerates the committed .fallowrc.json from hancrafted.config.yaml with no drift', () => {
      // ARRANGE
      const config = parse(readFileSync('hancrafted.config.yaml', 'utf8')) as { project: { zones: unknown } };
      const committed: unknown = JSON.parse(readFileSync('.fallowrc.json', 'utf8'));
      const expected = fallowConfigOf(zonesOf(config.project.zones));
      // ACT
      const actual = describeDrift(committed, expected);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('zones', () => {
    it('refuses a zone listed after a broader zone that already matches every file it names', () => {
      // ARRANGE
      const { 'slots:test': test, slots, ...rest } = ZONES;
      const shadowed: Zones = { ...rest, slots, 'slots:test': test };
      // ACT
      const act = () => generated(shadowed);
      // ASSERT
      expect(act).toThrow(
        "project.zones: zone 'slots:test' is listed after 'slots', which already matches every file it names; list the narrower zone first",
      );
    });

    it('refuses a mayImport entry that names no zone', () => {
      // ARRANGE
      const zones: Zones = { host: { files: ['packages/host/src/**'], mayImport: ['kernal'] } };
      // ACT
      const act = () => generated(zones);
      // ASSERT
      expect(act).toThrow("project.zones.host.mayImport: 'kernal' is no zone in project.zones");
    });
  });

  describe('input', () => {
    it('refuses a zone with no files', () => {
      // ARRANGE
      const raw = { a: { mayImport: [] } };
      // ACT
      const act = () => zonesOf(raw);
      // ASSERT
      expect(act).toThrow('project.zones.a.files must be a non-empty list of path patterns');
    });

    it('refuses a zone without mayImport', () => {
      // ARRANGE
      const raw = { a: { files: ['x/**'] } };
      // ACT
      const act = () => zonesOf(raw);
      // ASSERT
      expect(act).toThrow('project.zones.a.mayImport must be a list of zone names');
    });

    it('refuses a mayImport that is not a list of zone names', () => {
      // ARRANGE
      const raw = { a: { files: ['x/**'], mayImport: 'b' } };
      // ACT
      const act = () => zonesOf(raw);
      // ASSERT
      expect(act).toThrow('project.zones.a.mayImport must be a list of zone names');
    });

    it('refuses a mayUseNode that is not true or false', () => {
      // ARRANGE
      const raw = { a: { files: ['x/**'], mayImport: [], mayUseNode: 1 } };
      // ACT
      const act = () => zonesOf(raw);
      // ASSERT
      expect(act).toThrow('project.zones.a.mayUseNode must be true or false');
    });

    it('refuses a pure that is not true or false', () => {
      // ARRANGE
      const raw = { a: { files: ['x/**'], mayImport: [], pure: 'yes' } };
      // ACT
      const act = () => zonesOf(raw);
      // ASSERT
      expect(act).toThrow('project.zones.a.pure must be true or false');
    });

    it('refuses a missing project.zones', () => {
      // ARRANGE
      const missing = undefined;
      // ACT
      const act = () => zonesOf(missing);
      // ASSERT
      expect(act).toThrow('project.zones must be an object of zones');
    });
  });

  describe('drift', () => {
    it('names a zone that the file lacks, a zone the config lacks and a zone whose patterns differ', () => {
      // ARRANGE
      const expected = generated();
      const committed = structuredClone(expected);
      const zones = committed.boundaries.zones;
      zones.splice(
        zones.findIndex((zone) => zone.name === 'cli'),
        1,
      );
      zones.push({ name: 'stray', patterns: ['stray/**'] });
      zones[0].patterns = ['packages/kernel/src/**'];
      // ACT
      const actual = describeDrift(committed, expected);
      // ASSERT
      expect(actual).toEqual([
        'zone missing from .fallowrc.json: cli',
        'zone not in project.zones: stray',
        'zone differs: kernel',
      ]);
    });

    it('names a rule whose allow list was widened and a call ban that was dropped', () => {
      // ARRANGE
      const expected = generated();
      const committed = structuredClone(expected);
      committed.boundaries.rules.find((rule) => rule.from === 'host')?.allow.push('cli');
      committed.boundaries.calls.forbidden = committed.boundaries.calls.forbidden.filter(
        (call) => call.from !== 'slots',
      );
      // ACT
      const actual = describeDrift(committed, expected);
      // ASSERT
      expect(actual).toEqual(['rule differs: host', 'call ban missing from .fallowrc.json: slots']);
    });

    it('names a changed top-level key', () => {
      // ARRANGE
      const expected = generated();
      const committed = { ...structuredClone(expected), entry: ['elsewhere.ts'] };
      // ACT
      const actual = describeDrift(committed, expected);
      // ASSERT
      expect(actual).toEqual(['entry differs']);
    });

    it('reports a file that is not an object as differing in full', () => {
      // ARRANGE
      const expected = generated();
      // ACT
      const actual = describeDrift('not json', expected);
      // ASSERT
      expect(actual).toEqual(['.fallowrc.json is not a JSON object']);
    });
  });
});

describe('edge cases', () => {
  describe('pure zones', () => {
    it('gives no pure zone to a folder of a Package outside its src folder', () => {
      // ARRANGE
      const zones: Zones = { docs: { files: ['packages/docs/**'], mayImport: [] } };
      // ACT
      const actual = zoneNames(generated(zones));
      // ASSERT
      expect(actual).toEqual(['docs']);
    });
  });

  describe('order', () => {
    it('accepts a narrower zone listed before the broader one', () => {
      // ARRANGE
      const zones: Zones = {
        'a:test': { files: ['packages/a/src/**/*.test.ts'], mayImport: [] },
        a: { files: ['packages/a/src/**'], mayImport: [] },
      };
      // ACT
      const actual = zoneNames(generated(zones));
      // ASSERT
      expect(actual).toEqual(['a:test', 'a:pure', 'a']);
    });
  });
});
