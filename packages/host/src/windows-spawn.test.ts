import { describe, expect, it } from 'vitest';
import { nodeMachine } from './node-machine.ts';
import { collapseCaseVariants, shellCommandLine, toolFileNames } from './windows-spawn.pure.ts';

describe('success cases', () => {
  describe('shellCommandLine', () => {
    it('joins the command and its arguments with spaces and leaves plain words bare', () => {
      // ARRANGE
      const args = ['run', '-s', 'lint'];
      // ACT
      const actual = shellCommandLine('npm', args);
      // ASSERT
      expect(actual).toBe('npm run -s lint');
    });

    it('wraps an argument with whitespace or a shell metacharacter in double quotes and escapes inner quotes', () => {
      // ARRANGE
      const args = ['a b', 'x&y', 'say "hi"'];
      // ACT
      const actual = shellCommandLine('tool', args);
      // ASSERT
      expect(actual).toBe('tool "a b" "x&y" "say \\"hi\\""');
    });
  });

  describe('toolFileNames', () => {
    it('lists the .cmd shim and the .exe on win32', () => {
      // ARRANGE
      const platform = 'win32';
      // ACT
      const actual = toolFileNames('fallow', platform);
      // ASSERT
      expect(actual).toEqual(['fallow.cmd', 'fallow.exe']);
    });
  });
});

describe('failure cases', () => {
  describe('toolFileNames', () => {
    it('lists only the bare name on darwin and linux', () => {
      // ARRANGE
      const platforms = ['darwin', 'linux'];
      // ACT
      const actual = platforms.map((platform) => toolFileNames('fallow', platform));
      // ASSERT
      expect(actual).toEqual([['fallow'], ['fallow']]);
    });
  });
});

describe('edge cases', () => {
  describe('collapseCaseVariants', () => {
    it('keeps one entry per case-insensitive name, under the last spelling given, in first-seen order', () => {
      // ARRANGE
      const environment = nodeMachine({}).baseEnvironment({ Path: '/first', HOME: '/home', PATH: '/second' });
      // ACT
      const actual = collapseCaseVariants(environment);
      // ASSERT
      expect(actual).toEqual({ PATH: '/second', HOME: '/home' });
      expect(Object.keys(actual)).toEqual(['PATH', 'HOME']);
    });

    it('returns an empty environment unchanged', () => {
      // ARRANGE
      const environment = nodeMachine({}).baseEnvironment();
      // ACT
      const actual = collapseCaseVariants(environment);
      // ASSERT
      expect(actual).toEqual({});
    });
  });
});
