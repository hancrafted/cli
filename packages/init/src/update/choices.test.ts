import { describe, expect, it } from 'vitest';

import { choicesOf } from './choices.pure.ts';

const config = (fields: Record<string, unknown>): string => JSON.stringify(fields);

const VALID = {
  integrations: ['archgate', 'oxlint'],
  adrPacks: ['hmod'],
  oxlintRules: ['complexity'],
  huskyHooks: ['pre-push'],
};

describe('success cases', () => {
  describe('choicesOf', () => {
    it('reads a valid ciBinary into the declared choices', () => {
      // ARRANGE
      const ciBinary = { command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' };
      // ACT
      const choices = choicesOf(config({ ...VALID, ciBinary }));
      // ASSERT
      expect(choices).toEqual({ declared: { ...VALID, ciBinary } });
    });

    it('reads the four saved choices into answers', () => {
      // ARRANGE
      const text = config(VALID);
      // ACT
      const choices = choicesOf(text);
      // ASSERT
      expect(choices).toEqual({ declared: VALID });
    });
  });
});

describe('failure cases', () => {
  describe('choicesOf', () => {
    it.each([
      ['an absolute path', { command: 'npm run b', path: '/dist/tool' }, 'relative'],
      ['a windows absolute path', { command: 'npm run b', path: 'C:\\dist\\tool' }, 'relative'],
      ['a path that leaves the root', { command: 'npm run b', path: 'dist/../../tool' }, '".."'],
      ['a backslash path that leaves the root', { command: 'npm run b', path: 'dist\\..\\tool' }, '".."'],
      ['a path ending in a dot', { command: 'npm run b', path: 'dist/.' }, 'directory'],
      ['a path holding an expression', { command: 'npm run b', path: 'dist/${{ env.X }}' }, 'expression'],
      ['a path with a star', { command: 'npm run b', path: 'dist/*' }, 'one file'],
      ['a path with a question mark', { command: 'npm run b', path: 'dist/t?' }, 'one file'],
      ['a path with a bracket', { command: 'npm run b', path: 'dist/[t]' }, 'one file'],
      ['a path with a brace', { command: 'npm run b', path: 'dist/{a,b}' }, 'one file'],
      ['a command holding an expression', { command: 'echo ${{ github.head_ref }}', path: 'dist/tool' }, 'expression'],
      ['an empty path', { command: 'npm run b', path: '' }, 'path must not be empty'],
      ['a directory path', { command: 'npm run b', path: 'dist/' }, 'directory'],
      ['an empty command', { command: '  ', path: 'dist/tool' }, 'command must not be empty'],
      ['a command over two lines', { command: 'a\nb', path: 'dist/tool' }, 'one line'],
      ['a missing path', { command: 'npm run b' }, 'needs a string'],
      ['a number for the command', { command: 3, path: 'dist/tool' }, 'needs a string'],
      ['an unknown key', { command: 'npm run b', path: 'dist/tool', shell: 'sh' }, 'shell'],
      ['a string', 'npm run b', 'must be an object'],
      ['a list', [], 'must be an object'],
    ])('refuses ciBinary with %s', (_what, ciBinary, message) => {
      // ARRANGE
      const text = config({ ...VALID, ciBinary });
      // ACT
      const choices = choicesOf(text);
      // ASSERT
      expect(choices).toEqual({ problem: expect.stringContaining(message) });
      expect(choices).toEqual({ problem: expect.stringContaining('"ciBinary"') });
    });

    it('names the missing key adrPacks', () => {
      // ARRANGE
      const { adrPacks: _missing, ...rest } = VALID;
      // ACT
      const choices = choicesOf(config(rest));
      // ASSERT
      expect(choices).toEqual({ problem: expect.stringContaining('adrPacks') });
    });

    it('names an integration this binary does not know', () => {
      // ARRANGE
      const text = config({ ...VALID, integrations: ['archgate', 'nope'] });
      // ACT
      const choices = choicesOf(text);
      // ASSERT
      expect(choices).toEqual({ problem: expect.stringContaining('nope') });
    });
  });
});

describe('edge cases', () => {
  describe('choicesOf', () => {
    it.each([undefined, null])('reads a ciBinary of %s as not set', (ciBinary) => {
      // ARRANGE
      const text = config({ ...VALID, ciBinary });
      // ACT
      const choices = choicesOf(text);
      // ASSERT
      expect(choices).toEqual({ declared: VALID });
    });

    it.each(['integrations', 'oxlintRules', 'huskyHooks'])('leaves the missing key %s to be inferred', (key) => {
      // ARRANGE
      const { [key]: _missing, ...rest } = VALID as Record<string, unknown>;
      // ACT
      const choices = choicesOf(config(rest));
      // ASSERT
      expect(choices).toEqual({ declared: expect.not.objectContaining({ [key]: expect.anything() }) });
    });
    it.each(['not json', '[]', '"text"'])('refuses %s as a config', (text) => {
      // ARRANGE
      const input = text;
      // ACT
      const choices = choicesOf(input);
      // ASSERT
      expect(choices).toHaveProperty('problem');
    });
  });
});
