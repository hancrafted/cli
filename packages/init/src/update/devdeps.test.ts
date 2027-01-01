import { describe, expect, it } from 'vitest';

import { dependencyName, devDependencyParts, installSpec, isDevDependency } from './devdeps.pure.ts';

const partsOf = (...dev: string[]) => devDependencyParts([{ kind: 'installDeps', dev }]);

describe('success cases', () => {
  describe('devDependencyParts', () => {
    it.each([
      ['archgate@~0.62.0', 'tool', '"~0.62.0"'],
      ['fallow@3.51.0', 'tool', '"~3.51.0"'],
      ['pkg@^2.1.0', 'tool', '"^2.1.0"'],
      ['husky', 'union', '"latest"'],
      ['typescript@7', 'union', '"7"'],
      ['tool@next', 'union', '"next"'],
      ['vite@^6.4.0 || ^7.0.0 || ^8.0.0', 'union', '"^6.4.0 || ^7.0.0 || ^8.0.0"'],
      ['vitest@>=5.1.2 <5.2.0', 'union', '">=5.1.2 <5.2.0"'],
      ['pkg@~1.2', 'union', '"~1.2"'],
      ['pkg@^2.1.0 <2.5.0', 'union', '"^2.1.0 <2.5.0"'],
    ] as const)('reads %s as a %s part whose shipped range is %s', (spec, policy, text) => {
      // ARRANGE
      // ACT
      const [part] = partsOf(spec);
      // ASSERT
      expect(part.policy).toBe(policy);
      expect(part.shipped).toEqual({ text });
      expect(isDevDependency(part)).toBe(true);
    });

    it('names a scoped package and escapes its pointer', () => {
      // ARRANGE
      // ACT
      const [part] = partsOf('@vitest/coverage-v8');
      // ASSERT
      expect(part.key).toBe('json:package.json#/devDependencies/@vitest~1coverage-v8');
      expect(dependencyName(part)).toBe('@vitest/coverage-v8');
      expect(installSpec(part)).toBe('@vitest/coverage-v8@latest');
    });

    it('installs an exact spec at the range npm saves under save-prefix ~', () => {
      // ARRANGE
      // ACT
      const [part] = partsOf('fallow@3.51.0');
      // ASSERT
      expect(installSpec(part)).toBe('fallow@~3.51.0');
    });
  });
});

describe('failure cases', () => {
  describe('isDevDependency', () => {
    it('is false for a script part of package.json', () => {
      // ARRANGE
      const part = { locator: { kind: 'json', path: 'package.json', pointer: '/scripts/test' } } as never;
      // ACT
      const result = isDevDependency(part);
      // ASSERT
      expect(result).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('devDependencyParts', () => {
    it('reads a plan with no install action as no parts', () => {
      // ARRANGE
      // ACT
      const parts = devDependencyParts([{ kind: 'notice', message: 'x' }]);
      // ASSERT
      expect(parts).toEqual([]);
    });
  });
});
