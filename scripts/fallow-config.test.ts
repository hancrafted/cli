import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  describeDrift,
  fallowConfigOf,
  packageGlobsOf,
  zoneGlobsOf,
  type FallowConfig,
  type ZoneGlobs,
} from './fallow-config.ts';

const ZONES: ZoneGlobs = {
  kernel: { globs: ['packages/kernel/src/**/*.types.ts', 'packages/kernel/src/index.ts'], allow: [] },
  host: { globs: ['packages/host/src/**'], allow: ['kernel'], gate: true },
  'slots:test': { globs: ['packages/slots/src/**/*.test.ts'], allow: ['kernel', 'host', 'slots'] },
  'slots:contract': { globs: ['packages/slots/src/contract.ts'], allow: ['kernel'], pure: true },
  slots: { globs: ['packages/slots/src/**'], allow: ['kernel', 'slots:contract'] },
  cli: { globs: ['packages/cli/src/**'], allow: ['kernel', 'host', 'slots'] },
  tooling: { globs: ['scripts/**', 'vitest.config.ts'], allow: [] },
};
const PACKAGES = ['packages/kernel/src', 'packages/host/src', 'packages/slots/src', 'packages/cli/src'];
const PURE_BANS = ['Date', 'Date.now', 'Math.random', 'process.*'];
const PROCESS_BAN = ['process.*'];

const generated = (zones: ZoneGlobs = ZONES, packages: readonly string[] = PACKAGES): FallowConfig =>
  fallowConfigOf(zones, packages);
const zoneNames = (config: FallowConfig): string[] => config.boundaries.zones.map((zone) => zone.name);
const allowOf = (config: FallowConfig, from: string): string[] | undefined =>
  config.boundaries.rules.find((rule) => rule.from === from)?.allow;
const calleesOf = (config: FallowConfig, from: string): string[] | undefined =>
  config.boundaries.calls.forbidden.find((call) => call.from === from)?.callee;

describe('success cases', () => {
  describe('zones', () => {
    it('lists the zones of zoneGlobs in order, each pure zone just before its parent', () => {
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

    it('takes a zone patterns from its globs and derives the pure patterns from each deep glob', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const patterns = Object.fromEntries(config.boundaries.zones.map((zone) => [zone.name, zone.patterns]));
      // ASSERT
      expect(patterns['slots']).toEqual(['packages/slots/src/**']);
      expect(patterns['slots:pure']).toEqual(['packages/slots/src/**/*.pure.ts']);
    });

    it('gives no pure zone to a file list, a typed glob or a folder outside every Package', () => {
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

    it('gives a zone that is the parent folder of a Package its own pure zone', () => {
      // ARRANGE
      const zones: ZoneGlobs = { tool: { globs: ['packages/tool/src/**'], allow: [] } };
      // ACT
      const actual = zoneNames(generated(zones, ['packages/tool/src/packages/*']));
      // ASSERT
      expect(actual).toEqual(['tool:pure', 'tool']);
    });
  });

  describe('rules', () => {
    it('allows the zones zoneGlobs names, each with its pure zone, and no zone itself', () => {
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

    it('leaves a gate, a zone that imports another package gate, and the zones outside Packages free', () => {
      // ARRANGE
      const config = generated();
      // ACT
      const actual = ['host', 'cli', 'kernel', 'tooling', 'slots:test'].map((from) => calleesOf(config, from));
      // ASSERT
      expect(actual).toEqual([undefined, undefined, undefined, undefined, undefined]);
    });

    it('forbids Date, Date.now, Math.random and process.* in a wildcard gate zone that declares itself pure', () => {
      // ARRANGE
      const zones: ZoneGlobs = {
        'md:scripts': { globs: ['packages/md/skills/*/scripts/**'], allow: [], gate: true, pure: true },
      };
      // ACT
      const config = generated(zones, ['packages/md/src/packages/*']);
      // ASSERT
      expect(calleesOf(config, 'md:scripts')).toEqual(PURE_BANS);
    });

    it('leaves a file-list zone free of bans unless it declares itself pure', () => {
      // ARRANGE
      const zones: ZoneGlobs = { 'md:list': { globs: ['packages/md/src/contract.ts'], allow: [] } };
      // ACT
      const config = generated(zones, ['packages/md/src/packages/*']);
      // ASSERT
      expect(calleesOf(config, 'md:list')).toBeUndefined();
    });

    it('bans process.* in a Package zone that imports a gate of its own package', () => {
      // ARRANGE
      const zones: ZoneGlobs = {
        'md:platform': { globs: ['packages/md/src/packages/platform/**'], allow: [], gate: true },
        'md:rules': { globs: ['packages/md/src/packages/rules/**'], allow: ['md:platform'] },
      };
      // ACT
      const config = generated(zones, ['packages/md/src/packages/*']);
      // ASSERT
      expect([calleesOf(config, 'md:platform'), calleesOf(config, 'md:rules')]).toEqual([undefined, PROCESS_BAN]);
    });
  });

  describe('this repository', () => {
    it('regenerates the committed .fallowrc.json from harness.config.json with no drift', () => {
      // ARRANGE
      const harness = JSON.parse(readFileSync('harness.config.json', 'utf8')) as Record<string, unknown>;
      const committed: unknown = JSON.parse(readFileSync('.fallowrc.json', 'utf8'));
      const expected = fallowConfigOf(zoneGlobsOf(harness.zoneGlobs), packageGlobsOf(harness.packageGlob));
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
      const shadowed: ZoneGlobs = { ...rest, slots, 'slots:test': test };
      // ACT
      const act = () => generated(shadowed);
      // ASSERT
      expect(act).toThrow(
        "zoneGlobs: zone 'slots:test' is listed after 'slots', which already matches every file it names; list the narrower zone first",
      );
    });

    it('refuses an allow entry that names no zone', () => {
      // ARRANGE
      const zones: ZoneGlobs = { host: { globs: ['packages/host/src/**'], allow: ['kernal'] } };
      // ACT
      const act = () => generated(zones);
      // ASSERT
      expect(act).toThrow("zoneGlobs.host.allow: 'kernal' is no zone in zoneGlobs");
    });
  });

  describe('input', () => {
    it('refuses a zone with no globs', () => {
      // ARRANGE
      const raw = { a: { allow: [] } };
      // ACT
      const act = () => zoneGlobsOf(raw);
      // ASSERT
      expect(act).toThrow('zoneGlobs.a.globs must be a non-empty list of globs');
    });

    it('refuses an allow that is not a list of zone names', () => {
      // ARRANGE
      const raw = { a: { globs: ['x/**'], allow: 'b' } };
      // ACT
      const act = () => zoneGlobsOf(raw);
      // ASSERT
      expect(act).toThrow('zoneGlobs.a.allow must be a list of zone names');
    });

    it('refuses a gate that is not true or false', () => {
      // ARRANGE
      const raw = { a: { globs: ['x/**'], allow: [], gate: 1 } };
      // ACT
      const act = () => zoneGlobsOf(raw);
      // ASSERT
      expect(act).toThrow('zoneGlobs.a.gate must be true or false');
    });

    it('refuses a pure that is not true or false', () => {
      // ARRANGE
      const raw = { a: { globs: ['x/**'], allow: [], pure: 'yes' } };
      // ACT
      const act = () => zoneGlobsOf(raw);
      // ASSERT
      expect(act).toThrow('zoneGlobs.a.pure must be true or false');
    });

    it('refuses a missing zoneGlobs and a missing packageGlob', () => {
      // ARRANGE
      const missing = undefined;
      // ACT
      const acts = [() => zoneGlobsOf(missing), () => packageGlobsOf(missing)];
      // ASSERT
      expect(acts[0]).toThrow('zoneGlobs must be an object of zones');
      expect(acts[1]).toThrow('packageGlob must be a folder glob or a list of them');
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
        'zone not in zoneGlobs: stray',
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
  describe('packageGlobsOf', () => {
    it('reads one glob given as a string and a list given as an array', () => {
      // ARRANGE
      const one = 'packages/a/src';
      const many = ['packages/a/src', 'packages/b/src'];
      // ACT
      const actual = [packageGlobsOf(one), packageGlobsOf(many)];
      // ASSERT
      expect(actual).toEqual([[one], many]);
    });

    it('lets * stand for one whole folder name when it places a zone in a Package', () => {
      // ARRANGE
      const zones: ZoneGlobs = { platform: { globs: ['packages/md/src/packages/platform/**'], allow: [] } };
      // ACT
      const actual = zoneNames(generated(zones, ['packages/md/src/packages/*']));
      // ASSERT
      expect(actual).toEqual(['platform:pure', 'platform']);
    });

    it('keeps a zone out of the Package area when only its first folder matches', () => {
      // ARRANGE
      const zones: ZoneGlobs = { docs: { globs: ['packages/docs/**'], allow: [] } };
      // ACT
      const actual = zoneNames(generated(zones, ['packages/a/src']));
      // ASSERT
      expect(actual).toEqual(['docs']);
    });
  });

  describe('order', () => {
    it('accepts a narrower zone listed before the broader one', () => {
      // ARRANGE
      const zones: ZoneGlobs = {
        'a:test': { globs: ['packages/a/src/**/*.test.ts'], allow: [] },
        a: { globs: ['packages/a/src/**'], allow: [] },
      };
      // ACT
      const actual = zoneNames(generated(zones, ['packages/a/src']));
      // ASSERT
      expect(actual).toEqual(['a:test', 'a:pure', 'a']);
    });
  });
});
