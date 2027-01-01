import { describe, expect, it } from 'vitest';

import { parseArgv } from './parse-argv.pure';

const DEFAULT_CONFIG = 'markdown-harness.config.yaml';
const DEFAULT_ROOT = '.';
const QUERY = 'query';
const ASSESS = 'assess';
const CHECK = 'check';
const AUDIT = 'audit';
const HELP = 'help';

const NO_INSTANT = '';

const REFUSED = { kind: 'refused', reason: '' };

const MODULES = [
  { key: 'frontmatter', commands: [CHECK, QUERY, AUDIT, ASSESS] },
  { key: 'body-structure', commands: [CHECK, QUERY, AUDIT] },
] as const;
const BOTH = ['frontmatter', 'body-structure'];

describe('success cases', () => {
  describe('parseArgv', () => {
    it('reads a query, asks every Module implementing it, and defaults the config', () => {
      // ARRANGE
      const target = 'docs/reference/api-limits.md';
      const invocation = {
        command: QUERY,
        modules: BOTH,
        path: target,
        root: DEFAULT_ROOT,
        config: DEFAULT_CONFIG,
        now: NO_INSTANT,
      };
      const expected = { kind: 'parsed', invocation };
      // ACT
      const actual = parseArgv([QUERY, target], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('defaults a bare invocation to an unscoped check', () => {
      // ARRANGE
      const invocation = {
        command: CHECK,
        modules: BOTH,
        path: '',
        root: DEFAULT_ROOT,
        config: DEFAULT_CONFIG,
        now: NO_INSTANT,
      };
      const expected = { kind: 'parsed', invocation };
      // ACT
      const actual = parseArgv([], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('scopes a command to the one Module named before it', () => {
      // ARRANGE
      const root = 'fixtures';
      const invocation = {
        command: AUDIT,
        modules: ['body-structure'],
        path: '',
        root,
        config: DEFAULT_CONFIG,
        now: NO_INSTANT,
      };
      const expected = { kind: 'parsed', invocation };
      // ACT
      const actual = parseArgv(['body-structure', AUDIT, '--root', root], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('asks only the Modules implementing an unscoped assessment, with its instant', () => {
      // ARRANGE
      const target = 'docs/research/yaml.md';
      const instant = '2026-12-01T00:00:00Z';
      const invocation = {
        command: ASSESS,
        modules: ['frontmatter'],
        path: target,
        root: DEFAULT_ROOT,
        config: DEFAULT_CONFIG,
        now: instant,
      };
      const expected = { kind: 'parsed', invocation };
      // ACT
      const actual = parseArgv([ASSESS, target, '--now', instant], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads an assessment with no instant, leaving the clock to the impure edge', () => {
      // ARRANGE
      const target = 'docs/research/yaml.md';
      const expected = NO_INSTANT;
      // ACT
      const parsed = parseArgv([ASSESS, target], MODULES);
      const actual = parsed.kind === 'parsed' ? parsed.invocation.now : undefined;
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('reads help as a command of its own, asking no Module', () => {
      // ARRANGE
      const invocation = {
        command: HELP,
        modules: [],
        path: '',
        root: DEFAULT_ROOT,
        config: DEFAULT_CONFIG,
        now: NO_INSTANT,
      };
      const expected = { kind: 'parsed', invocation };
      // ACT
      const actual = parseArgv(['--help'], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('parseArgv', () => {
    it('refuses a scoped command the Module does not implement, naming the Modules that do', () => {
      // ARRANGE
      const expected = { kind: 'refused', reason: 'body-structure does not implement assess; frontmatter does' };
      // ACT
      const actual = parseArgv(['body-structure', ASSESS, 'docs/a.md'], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an unknown word, naming the commands and the Modules', () => {
      // ARRANGE
      const reason =
        '"frontmater" is neither a command nor a Module. Commands: check, query, audit, assess, index. Modules: frontmatter, body-structure';
      const expected = { kind: 'refused', reason };
      // ACT
      const actual = parseArgv(['frontmater', CHECK], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses a Module name with no command, naming the commands it implements', () => {
      // ARRANGE
      const expected = { kind: 'refused', reason: 'body-structure needs a command: check, query, audit' };
      // ACT
      const actual = parseArgv(['body-structure', '--root', 'docs'], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an unscoped command no Module implements', () => {
      // ARRANGE
      const threeOnly = [{ key: 'body-structure', commands: [CHECK, QUERY, AUDIT] }] as const;
      const expected = { kind: 'refused', reason: 'no Module implements assess' };
      // ACT
      const actual = parseArgv([ASSESS, 'docs/a.md'], threeOnly);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses the retired flag form of a command rather than aliasing it', () => {
      // ARRANGE
      const argv = ['--check'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses operands on audit', () => {
      // ARRANGE
      const argv = [AUDIT, CHECK];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses root combined with query, because a query has no corpus', () => {
      // ARRANGE
      const argv = ['--root', 'docs', QUERY, 'docs/a.md'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses an unknown flag', () => {
      // ARRANGE
      const argv = ['--verbose'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses a flag given twice rather than taking the last', () => {
      // ARRANGE
      const argv = ['--root', 'a', '--root', 'b'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses a flag written with no value', () => {
      // ARRANGE
      const argv = ['--config'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses a value that begins with two dashes', () => {
      // ARRANGE
      const argv = ['--config', '--root'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses help beside a real command rather than letting help win', () => {
      // ARRANGE
      const argv = [CHECK, '--help'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses a root beside an assessment, which answers about one path', () => {
      // ARRANGE
      const argv = [ASSESS, 'docs/a.md', '--root', 'fixtures'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses an instant beside a command that reads no clock', () => {
      // ARRANGE
      const argv = [CHECK, '--now', '2026-12-01T00:00:00Z'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses an instant it could not compare against', () => {
      // ARRANGE
      const argv = [ASSESS, 'docs/a.md', '--now', 'yesterday'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });
  });
});

describe('edge cases', () => {
  describe('parseArgv', () => {
    it('refuses a query with no path', () => {
      // ARRANGE
      const expected = REFUSED;
      // ACT
      const actual = parseArgv([QUERY], MODULES);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('takes a path that spells a command or a Module name as a path', () => {
      // ARRANGE
      const expected = ['check', 'frontmatter'];
      // ACT
      const parsed = [parseArgv([QUERY, 'check'], MODULES), parseArgv([QUERY, 'frontmatter'], MODULES)];
      const actual = parsed.map((each) => (each.kind === 'parsed' ? each.invocation.path : undefined));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses a Module name followed by a word that is no command', () => {
      // ARRANGE
      const argv = ['frontmatter', 'frontmatter'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('refuses help beside a flag it would only have ignored', () => {
      // ARRANGE
      const argv = ['--help', '--config', 'fixtures/valid-test-config.yaml'];
      // ACT
      const actual = parseArgv(argv, MODULES);
      // ASSERT
      expect(actual).toEqual(REFUSED);
    });

    it('names "do" when more than one other Module implements the command', () => {
      // ARRANGE
      const three = [
        { key: 'a', commands: [CHECK] },
        { key: 'b', commands: [CHECK, ASSESS] },
        { key: 'c', commands: [ASSESS] },
      ] as const;
      const expected = { kind: 'refused', reason: 'a does not implement assess; b, c do' };
      // ACT
      const actual = parseArgv(['a', ASSESS, 'docs/a.md'], three);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
