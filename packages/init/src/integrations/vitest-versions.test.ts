import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sourceTreeRoot } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';

import { satisfies } from '../apply/semver-range.pure.ts';
import type { Action, PlanInput } from '../plan/plan.types.ts';
import { dependencyName, devDependencyParts } from '../update/devdeps.pure.ts';
import { mutation } from './mutation.pure.ts';
import { VITE_DEPENDENCY, VITE_RANGE, VITEST_RANGE, vitest } from './vitest.pure.ts';

interface PackageManifest {
  readonly version: string;
  readonly devDependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

const ROOT = sourceTreeRoot();

const manifestAt = (folder: string): PackageManifest =>
  JSON.parse(readFileSync(join(ROOT, folder, 'package.json'), 'utf8')) as PackageManifest;

const installedVersion = (name: string): string => manifestAt(join('node_modules', name)).version;

const declaredBase = (name: string): string => (manifestAt('').devDependencies?.[name] ?? '').replace(/^[~^]/, '');

const BOTH: PlanInput = { answers: { integrations: ['vitest', 'mutation'] } } as unknown as PlanInput;

const shippedRanges = (actions: Action[]): Record<string, { policy: string; text: string }> =>
  Object.fromEntries(
    devDependencyParts(actions).map((part) => [
      dependencyName(part),
      { policy: part.policy, text: 'text' in part.shipped ? part.shipped.text : '' },
    ]),
  );

const installSpecs = (actions: Action[]): string[] =>
  actions.flatMap((action) => (action.kind === 'installDeps' ? action.dev : []));

describe('success cases', () => {
  describe('vitest and mutation install specs', () => {
    it('ships vite, vitest and coverage-v8 as adopter-owned union parts at their ranges', () => {
      // ARRANGE
      const expected = {
        vitest: { policy: 'union', text: '">=5.1.2 <5.2.0"' },
        '@vitest/coverage-v8': { policy: 'union', text: '">=5.1.2 <5.2.0"' },
        vite: { policy: 'union', text: '"^6.4.0 || ^7.0.0 || ^8.0.0"' },
      };
      // ACT
      const ranges = shippedRanges(vitest.plan(BOTH));
      // ASSERT
      expect(ranges).toEqual(expected);
    });

    it('ships vite from mutation as the same union part vitest ships', () => {
      // ARRANGE
      const vitePointer = 'json:package.json#/devDependencies/vite';
      // ACT
      const fromMutation = devDependencyParts(mutation.plan(BOTH)).find(({ key }) => key === vitePointer);
      const fromVitest = devDependencyParts(vitest.plan(BOTH)).find(({ key }) => key === vitePointer);
      // ASSERT
      expect(fromMutation).toEqual(fromVitest);
      expect(installSpecs(mutation.plan(BOTH))).toContain(VITE_DEPENDENCY);
      expect(installSpecs(vitest.plan(BOTH))).toContain(VITE_DEPENDENCY);
    });
  });

  describe('the ranges agree with this repository', () => {
    it('holds the installed vitest and coverage-v8 inside VITEST_RANGE and vite inside VITE_RANGE', () => {
      // ARRANGE
      const installed = {
        vitest: installedVersion('vitest'),
        coverage: installedVersion('@vitest/coverage-v8'),
        vite: installedVersion('vite'),
      };
      // ACT
      const inside = {
        vitest: satisfies(installed.vitest, VITEST_RANGE),
        coverage: satisfies(installed.coverage, VITEST_RANGE),
        vite: satisfies(installed.vite, VITE_RANGE),
      };
      // ASSERT
      expect(inside).toEqual({ vitest: true, coverage: true, vite: true });
    });

    it('takes VITE_RANGE from the peer range the installed vitest declares for vite', () => {
      // ARRANGE
      const peers = manifestAt('node_modules/vitest').peerDependencies ?? {};
      // ACT
      const peerRange = peers.vite;
      // ASSERT
      expect(peerRange).toBe(VITE_RANGE);
    });
  });
});

describe('failure cases', () => {
  describe('the ranges agree with this repository', () => {
    it('reads the next vitest minor as outside VITEST_RANGE, so a vitest bump fails here first', () => {
      // ARRANGE
      const [major, minor] = installedVersion('vitest').split('.').map(Number);
      const nextMinor = `${major}.${minor + 1}.0`;
      // ACT
      const inside = satisfies(nextMinor, VITEST_RANGE);
      // ASSERT
      expect(inside).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('the ranges agree with this repository', () => {
    it('holds the versions the root package.json declares inside the shipped ranges', () => {
      // ARRANGE
      const declared = {
        vitest: declaredBase('vitest'),
        coverage: declaredBase('@vitest/coverage-v8'),
        vite: declaredBase('vite'),
      };
      // ACT
      const inside = {
        vitest: satisfies(declared.vitest, VITEST_RANGE),
        coverage: satisfies(declared.coverage, VITEST_RANGE),
        vite: satisfies(declared.vite, VITE_RANGE),
      };
      // ASSERT
      expect(inside).toEqual({ vitest: true, coverage: true, vite: true });
    });

    it('holds the vitest coverage-v8 peers inside VITEST_RANGE', () => {
      // ARRANGE
      const peers = manifestAt('node_modules/@vitest/coverage-v8').peerDependencies ?? {};
      // ACT
      const inside = satisfies(peers.vitest ?? '', VITEST_RANGE);
      // ASSERT
      expect(inside).toBe(true);
    });
  });
});
