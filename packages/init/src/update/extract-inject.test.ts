import { describe, expect, it } from 'vitest';

import { extract } from './extract.pure.ts';
import { inject } from './inject.pure.ts';
import { relPath } from './locator.pure.ts';
import type { Locator } from './part.types.ts';

const file: Locator = { kind: 'file', path: relPath('ci.yml') };
const htmlBlock: Locator = { kind: 'block', path: relPath('AGENTS.md'), name: 'docs', comment: 'html' };
const hashBlock: Locator = { kind: 'block', path: relPath('.husky/pre-commit'), name: '', comment: 'hash' };
const script: Locator = { kind: 'json', path: relPath('package.json'), pointer: '/scripts/verify' };
const item: Locator = { kind: 'jsonItem', path: relPath('s.json'), pointer: '/permissions/allow', item: 'Bash(a)' };
const line: Locator = { kind: 'line', path: relPath('.gitignore'), line: 'dist/' };
const link: Locator = { kind: 'link', path: relPath('.claude/rules/a.md') };
const skill: Locator = { kind: 'skill', name: 'drive' };

const lock = (names: readonly string[]): string =>
  `${JSON.stringify({ version: 2, skills: Object.fromEntries(names.map((name) => [name, { source: `s/${name}` }])) }, null, 2)}\n`;

const parsed = (text: string | undefined): unknown => JSON.parse(text ?? 'null');

const typed = <T>(rows: readonly T[]): readonly T[] => rows;

describe('success cases', () => {
  describe('file', () => {
    it('reads the whole text and replaces it', () => {
      // ARRANGE
      const text = 'name: ci\n';
      // ACT
      const read = extract(file, text);
      const written = inject(file, 'old\n', text);
      // ASSERT
      expect(read).toBe(text);
      expect(written).toBe(text);
    });

    it('deletes the file when the text is removed', () => {
      // ARRANGE
      const existing = 'old\n';
      // ACT
      const actual = inject(file, existing, undefined);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });

  describe('block', () => {
    it('appends an html block after existing text and reads the body back', () => {
      // ARRANGE
      const existing = '# Title\n';
      const body = 'one\ntwo';
      // ACT
      const written = inject(htmlBlock, existing, body);
      const read = extract(htmlBlock, written);
      // ASSERT
      expect(written).toBe('# Title\n\n<!-- harness:begin docs -->\n\none\ntwo\n\n<!-- harness:end docs -->\n');
      expect(read).toBe(body);
    });

    it('replaces only the body between the markers', () => {
      // ARRANGE
      const existing = 'top\n\n<!-- harness:begin docs -->\n\nold\n\n<!-- harness:end docs -->\n\nbottom\n';
      // ACT
      const actual = inject(htmlBlock, existing, 'new');
      // ASSERT
      expect(actual).toBe('top\n\n<!-- harness:begin docs -->\n\nnew\n\n<!-- harness:end docs -->\n\nbottom\n');
    });

    it('writes an unnamed hash block with single newlines', () => {
      // ARRANGE
      const body = 'npm test';
      // ACT
      const written = inject(hashBlock, '#!/bin/sh\n', body);
      // ASSERT
      expect(written).toBe('#!/bin/sh\n\n# harness:begin\nnpm test\n# harness:end\n');
      expect(extract(hashBlock, written)).toBe(body);
    });

    it('removes a block with its markers and the gap before it', () => {
      // ARRANGE
      const existing = 'top\n\n<!-- harness:begin docs -->\n\nold\n\n<!-- harness:end docs -->\n\nbottom\n';
      // ACT
      const actual = inject(htmlBlock, existing, undefined);
      // ASSERT
      expect(actual).toBe('top\n\nbottom\n');
    });

    it('reads a block from a CRLF file', () => {
      // ARRANGE
      const existing = 'top\r\n\r\n<!-- harness:begin docs -->\r\n\r\nold\r\n\r\n<!-- harness:end docs -->\r\n';
      // ACT
      const actual = extract(htmlBlock, existing);
      // ASSERT
      expect(actual).toBe('old');
    });
  });

  describe('json', () => {
    it('reads a string value as JSON text', () => {
      // ARRANGE
      const existing = JSON.stringify({ scripts: { verify: 'node a.js' } });
      // ACT
      const actual = extract(script, existing);
      // ASSERT
      expect(actual).toBe('"node a.js"');
    });

    it('sets a value, keeps its neighbours and keeps a compact file compact', () => {
      // ARRANGE
      const existing = JSON.stringify({ name: 'app', scripts: { test: 't' } });
      const expected = JSON.stringify({ name: 'app', scripts: { test: 't', verify: 'node b.js' } });
      // ACT
      const actual = inject(script, existing, '"node b.js"');
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('writes a new file at two-space indent with a final newline', () => {
      // ARRANGE
      const expected = '{\n  "scripts": {\n    "verify": "x"\n  }\n}\n';
      // ACT
      const actual = inject(script, undefined, '"x"');
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('creates the file and the objects on the way', () => {
      // ARRANGE
      const text = '"x"';
      // ACT
      const actual = inject(script, undefined, text);
      // ASSERT
      expect(parsed(actual)).toEqual({ scripts: { verify: 'x' } });
    });

    it('removes a key', () => {
      // ARRANGE
      const existing = JSON.stringify({ scripts: { verify: 'x', test: 't' } });
      // ACT
      const actual = inject(script, existing, undefined);
      // ASSERT
      expect(parsed(actual)).toEqual({ scripts: { test: 't' } });
    });

    it('reads and writes a non-string value', () => {
      // ARRANGE
      const locator: Locator = { kind: 'json', path: relPath('c.json'), pointer: '/mutation/enabled' };
      // ACT
      const written = inject(locator, '{}', 'true');
      const read = extract(locator, written);
      // ASSERT
      expect(read).toBe('true');
    });

    it('unescapes pointer segments', () => {
      // ARRANGE
      const locator: Locator = { kind: 'json', path: relPath('c.json'), pointer: '/a~1b/c~0d' };
      const existing = JSON.stringify({ 'a/b': { 'c~d': 1 } });
      // ACT
      const actual = extract(locator, existing);
      // ASSERT
      expect(actual).toBe('1');
    });
  });

  describe('jsonItem', () => {
    it('finds a member of the array', () => {
      // ARRANGE
      const existing = JSON.stringify({ permissions: { allow: ['Bash(b)', 'Bash(a)'] } });
      // ACT
      const actual = extract(item, existing);
      // ASSERT
      expect(actual).toBe('Bash(a)');
    });

    it('appends a missing member and creates the array', () => {
      // ARRANGE
      const existing = JSON.stringify({ permissions: { allow: ['Bash(b)'] } });
      // ACT
      const appended = inject(item, existing, 'Bash(a)');
      const created = inject(item, '{}', 'Bash(a)');
      // ASSERT
      expect(parsed(appended)).toEqual({ permissions: { allow: ['Bash(b)', 'Bash(a)'] } });
      expect(parsed(created)).toEqual({ permissions: { allow: ['Bash(a)'] } });
    });

    it('does not duplicate a member already there', () => {
      // ARRANGE
      const existing = JSON.stringify({ permissions: { allow: ['Bash(a)'] } });
      // ACT
      const actual = inject(item, existing, 'Bash(a)');
      // ASSERT
      expect(parsed(actual)).toEqual({ permissions: { allow: ['Bash(a)'] } });
    });

    it('removes a member', () => {
      // ARRANGE
      const existing = JSON.stringify({ permissions: { allow: ['Bash(a)', 'Bash(b)'] } });
      // ACT
      const actual = inject(item, existing, undefined);
      // ASSERT
      expect(parsed(actual)).toEqual({ permissions: { allow: ['Bash(b)'] } });
    });
  });

  describe('line', () => {
    it('finds a line by its trimmed text', () => {
      // ARRANGE
      const existing = 'node_modules/\n  dist/  \n';
      // ACT
      const actual = extract(line, existing);
      // ASSERT
      expect(actual).toBe('dist/');
    });

    it('appends a missing line and leaves a present one', () => {
      // ARRANGE
      const present = 'a\ndist/\n';
      const absent = 'a';
      // ACT
      const kept = inject(line, present, 'dist/');
      const added = inject(line, absent, 'dist/');
      // ASSERT
      expect(kept).toBe(present);
      expect(added).toBe('a\ndist/\n');
    });

    it('removes every copy of the line', () => {
      // ARRANGE
      const existing = 'a\ndist/\nb\ndist/\n';
      // ACT
      const actual = inject(line, existing, undefined);
      // ASSERT
      expect(actual).toBe('a\nb\n');
    });
  });

  describe('link', () => {
    it('treats the target as the text', () => {
      // ARRANGE
      const target = '../../a.md';
      // ACT
      const read = extract(link, target);
      const written = inject(link, undefined, target);
      // ASSERT
      expect(read).toBe(target);
      expect(written).toBe(target);
    });
  });

  describe('skill', () => {
    it('reads the lock entry as JSON text', () => {
      // ARRANGE
      const existing = lock(['drive', 'other']);
      // ACT
      const actual = extract(skill, existing);
      // ASSERT
      expect(actual).toBe('{"source":"s/drive"}');
    });

    it('writes one entry and keeps the other entries', () => {
      // ARRANGE
      const existing = lock(['other']);
      // ACT
      const actual = inject(skill, existing, '{"source":"s/drive"}');
      // ASSERT
      expect(parsed(actual)).toEqual({
        version: 2,
        skills: { other: { source: 's/other' }, drive: { source: 's/drive' } },
      });
    });

    it('removes one entry and keeps the other entries', () => {
      // ARRANGE
      const existing = lock(['drive', 'other']);
      // ACT
      const actual = inject(skill, existing, undefined);
      // ASSERT
      expect(parsed(actual)).toEqual({ version: 2, skills: { other: { source: 's/other' } } });
    });
  });
});

describe('failure cases', () => {
  describe('extract', () => {
    it.each(
      typed<[string, Locator]>([
        ['a file that is missing', file],
        ['a block that is missing', htmlBlock],
        ['a json value that is missing', script],
        ['an array item that is missing', item],
        ['a line that is missing', line],
        ['a skill that is missing', skill],
      ]),
    )('finds nothing for %s', (_name, locator) => {
      // ARRANGE
      const missing = undefined;
      // ACT
      const actual = extract(locator, missing);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it.each(
      typed<[string, Locator]>([
        ['a block with no markers', htmlBlock],
        ['a json value in a file with other content', script],
        ['an item in an unrelated array', item],
        ['a skill the lock lacks', skill],
      ]),
    )('finds nothing for %s in a file that lacks it', (_name, locator) => {
      // ARRANGE
      const other = lock(['other']);
      // ACT
      const actual = extract(locator, locator.kind === 'block' ? '# Title\n' : other);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('finds nothing in text that is not JSON', () => {
      // ARRANGE
      const broken = '{ not json';
      // ACT
      const actual = extract(script, broken);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('finds nothing through a non-object on the pointer path', () => {
      // ARRANGE
      const existing = JSON.stringify({ scripts: 'oops' });
      // ACT
      const actual = extract(script, existing);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });

  describe('inject', () => {
    it('refuses to write into text that is not JSON', () => {
      // ARRANGE
      const broken = '{ not json';
      // ACT
      const attempt = () => inject(script, broken, '"x"');
      // ASSERT
      expect(attempt).toThrow(/not valid JSON/);
    });

    it('refuses to write through a non-object on the pointer path', () => {
      // ARRANGE
      const existing = JSON.stringify({ scripts: 'oops' });
      // ACT
      const attempt = () => inject(script, existing, '"x"');
      // ASSERT
      expect(attempt).toThrow(/\/scripts/);
    });

    it.each([
      [
        'two blocks of one name',
        '<!-- harness:begin docs -->\nA\n<!-- harness:end docs -->\n\n<!-- harness:begin docs -->\nB\n<!-- harness:end docs -->\n',
        /duplicate/,
      ],
      [
        'an end before the begin',
        '<!-- harness:end docs -->\n<!-- harness:begin docs -->\nA\n<!-- harness:end docs -->\n',
        /duplicate/,
      ],
      ['a stray end only', 'top\n<!-- harness:end docs -->\n', /unpaired/],
      ['a begin with no end', 'top\n\n<!-- harness:begin docs -->\n\nold\n', /unpaired/],
      ['an end above its begin', '<!-- harness:end docs -->\nA\n<!-- harness:begin docs -->\n', /unpaired/],
    ])('refuses to read %s', (_name, existing, message) => {
      // ARRANGE
      const expected = message;
      // ACT
      const attempt = () => extract(htmlBlock, existing);
      // ASSERT
      expect(attempt).toThrow(expected);
    });

    it.each([
      ['write', 'C'],
      ['remove', undefined],
    ])('refuses to %s a block whose name appears twice', (_name, text) => {
      // ARRANGE
      const existing =
        '<!-- harness:begin docs -->\nA\n<!-- harness:end docs -->\n\n<!-- harness:begin docs -->\nB\n<!-- harness:end docs -->\n';
      // ACT
      const attempt = () => inject(htmlBlock, existing, text);
      // ASSERT
      expect(attempt).toThrow(/duplicate/);
    });

    it('refuses an unpaired block marker', () => {
      // ARRANGE
      const existing = 'top\n\n<!-- harness:begin docs -->\n\nold\n';
      // ACT
      const attempt = () => inject(htmlBlock, existing, 'new');
      // ASSERT
      expect(attempt).toThrow(/unpaired/);
    });

    it('refuses an array item written into a non-array', () => {
      // ARRANGE
      const existing = JSON.stringify({ permissions: { allow: 'x' } });
      // ACT
      const attempt = () => inject(item, existing, 'Bash(a)');
      // ASSERT
      expect(attempt).toThrow(/array/);
    });
  });
});

describe('edge cases', () => {
  describe('block', () => {
    it('writes a block into an empty file', () => {
      // ARRANGE
      const body = 'one';
      // ACT
      const actual = inject(htmlBlock, undefined, body);
      // ASSERT
      expect(actual).toBe('<!-- harness:begin docs -->\n\none\n\n<!-- harness:end docs -->\n');
    });

    it.each([
      {
        name: 'an html block at the top',
        locator: htmlBlock,
        existing: '<!-- harness:begin docs -->\n\nold\n\n<!-- harness:end docs -->\n\n# Mine\n',
        expected: '# Mine\n',
      },
      {
        name: 'a hash block at the top',
        locator: hashBlock,
        existing: '# harness:begin\nnpm test\n# harness:end\nnpm run mine\n',
        expected: 'npm run mine\n',
      },
      {
        name: 'a hash block between lines with no blank line around it',
        locator: hashBlock,
        existing: '#!/bin/sh\n# harness:begin\nnpm test\n# harness:end\nnpm run mine\n',
        expected: '#!/bin/sh\nnpm run mine\n',
      },
    ])('removes $name without leaving a blank line', ({ locator, existing, expected }) => {
      // ARRANGE
      const removed = undefined;
      // ACT
      const actual = inject(locator, existing, removed);
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('deletes a file whose only content was the removed block', () => {
      // ARRANGE
      const existing = '<!-- harness:begin docs -->\n\nold\n\n<!-- harness:end docs -->\n';
      // ACT
      const actual = inject(htmlBlock, existing, undefined);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('does not read a named hash block as the unnamed one', () => {
      // ARRANGE
      const existing = '# harness:begin lint\nnpx lint\n# harness:end lint\n';
      // ACT
      const actual = extract(hashBlock, existing);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('does not read block ab as block a', () => {
      // ARRANGE
      const shortName: Locator = { kind: 'block', path: relPath('x'), name: 'a', comment: 'hash' };
      const existing = '# harness:begin ab\nB\n# harness:end ab\n';
      // ACT
      const actual = extract(shortName, existing);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('appends the unnamed hash block beside a named one and leaves the named one', () => {
      // ARRANGE
      const existing = '# harness:begin lint\nnpx lint\n# harness:end lint\n';
      const expected =
        '# harness:begin lint\nnpx lint\n# harness:end lint\n\n# harness:begin\nnpm test\n# harness:end\n';
      // ACT
      const actual = inject(hashBlock, existing, 'npm test');
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('keeps CRLF line endings when it writes a block', () => {
      // ARRANGE
      const existing = 'intro\r\n\r\n<!-- harness:begin docs -->\r\n\r\nold\r\n\r\n<!-- harness:end docs -->\r\n';
      const expected = 'intro\r\n\r\n<!-- harness:begin docs -->\r\n\r\nnew\r\nx\r\n\r\n<!-- harness:end docs -->\r\n';
      // ACT
      const actual = inject(htmlBlock, existing, 'new\nx');
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('reads a multi-line block from a CRLF file with LF lines', () => {
      // ARRANGE
      const existing = '<!-- harness:begin docs -->\r\n\r\none\r\ntwo\r\n\r\n<!-- harness:end docs -->\r\n';
      // ACT
      const actual = extract(htmlBlock, existing);
      // ASSERT
      expect(actual).toBe('one\ntwo');
    });

    it('keeps another block with another name', () => {
      // ARRANGE
      const existing =
        '<!-- harness:begin other -->\n\nx\n\n<!-- harness:end other -->\n\n<!-- harness:begin docs -->\n\nold\n\n<!-- harness:end docs -->\n';
      // ACT
      const actual = inject(htmlBlock, existing, 'new');
      // ASSERT
      expect(extract({ ...htmlBlock, name: 'other' }, actual)).toBe('x');
      expect(extract(htmlBlock, actual)).toBe('new');
    });
  });

  describe('removal', () => {
    it.each(
      typed<[string, Locator]>([
        ['a link', link],
        ['a block', htmlBlock],
        ['a line', line],
        ['a json value', script],
      ]),
    )('leaves a missing file missing when it removes %s', (_name, locator) => {
      // ARRANGE
      const missing = undefined;
      // ACT
      const actual = inject(locator, missing, undefined);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });

  describe('json', () => {
    it('reads a value from a file that starts with a byte order mark', () => {
      // ARRANGE
      const existing = '\uFEFF{"scripts":{"verify":"a"}}\n';
      // ACT
      const actual = extract(script, existing);
      // ASSERT
      expect(actual).toBe('"a"');
    });

    it('keeps the byte order mark and CRLF when it writes a value', () => {
      // ARRANGE
      const existing = '\uFEFF{\r\n  "scripts": {\r\n    "verify": "a"\r\n  }\r\n}\r\n';
      const expected = '\uFEFF{\r\n  "scripts": {\r\n    "verify": "b"\r\n  }\r\n}\r\n';
      // ACT
      const actual = inject(script, existing, '"b"');
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('keeps a four-space indent when it sets a value', () => {
      // ARRANGE
      const existing = '{\n    "name": "app",\n    "scripts": {\n        "verify": "a"\n    }\n}\n';
      const expected = '{\n    "name": "app",\n    "scripts": {\n        "verify": "b"\n    }\n}\n';
      // ACT
      const actual = inject(script, existing, '"b"');
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('keeps a tab indent and a missing final newline', () => {
      // ARRANGE
      const existing = '{\n\t"scripts": {\n\t\t"verify": "a"\n\t}\n}';
      const expected = '{\n\t"scripts": {\n\t\t"verify": "b"\n\t}\n}';
      // ACT
      const actual = inject(script, existing, '"b"');
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('keeps the init layout of a seeded config when it sets one key', () => {
      // ARRANGE
      const version: Locator = { kind: 'json', path: relPath('harness.config.json'), pointer: '/hancraftedVersion' };
      const existing = '{\n  "sourceGlobs": ["src/**/*.ts"],\n  "zoneGlobs": {},\n  "hancraftedVersion": "0.2.0"\n}\n';
      const expected = '{\n  "sourceGlobs": ["src/**/*.ts"],\n  "zoneGlobs": {},\n  "hancraftedVersion": "0.3.0"\n}\n';
      // ACT
      const actual = inject(version, existing, '"0.3.0"');
      // ASSERT
      expect(actual).toBe(expected);
    });

    it.each(
      typed<{ name: string; locator: Locator; existing: string; text: string | undefined }>([
        {
          name: 'a value that is already set',
          locator: script,
          existing: '{ "scripts": {"verify":   "a"} }',
          text: '"a"',
        },
        { name: 'a removed key that is absent', locator: script, existing: '{ "name":"app" }', text: undefined },
        {
          name: 'an array item already present',
          locator: item,
          existing: '{"permissions":{"allow":[ "Bash(a)" ]}}',
          text: 'Bash(a)',
        },
        {
          name: 'a removed array item that is absent',
          locator: item,
          existing: '{"permissions":{"allow":[ "Bash(b)" ]}}',
          text: undefined,
        },
        { name: 'a removed array item with no array', locator: item, existing: '{ "x": 1 }', text: undefined },
      ]),
    )('returns the file byte for byte for $name', ({ locator, existing, text }) => {
      // ARRANGE
      const unchanged = existing;
      // ACT
      const actual = inject(locator, existing, text);
      // ASSERT
      expect(actual).toBe(unchanged);
    });

    it('makes an empty object when the only key is removed', () => {
      // ARRANGE
      const existing = JSON.stringify({ scripts: { verify: 'x' } });
      // ACT
      const actual = inject(script, existing, undefined);
      // ASSERT
      expect(parsed(actual)).toEqual({ scripts: {} });
    });

    it('leaves a file alone when removing a key that is not there', () => {
      // ARRANGE
      const existing = JSON.stringify({ name: 'app' });
      // ACT
      const actual = inject(script, existing, undefined);
      // ASSERT
      expect(parsed(actual)).toEqual({ name: 'app' });
    });

    it('does not read the prototype through __proto__', () => {
      // ARRANGE
      const locator: Locator = { kind: 'json', path: relPath('c.json'), pointer: '/__proto__' };
      // ACT
      const actual = extract(locator, '{}');
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('does not read an inherited property', () => {
      // ARRANGE
      const locator: Locator = { kind: 'json', path: relPath('c.json'), pointer: '/constructor' };
      // ACT
      const actual = extract(locator, '{}');
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });

  describe('line', () => {
    it('appends to a CRLF file with a CRLF line', () => {
      // ARRANGE
      const existing = 'a\r\nb\r\n';
      // ACT
      const actual = inject(line, existing, 'dist/');
      // ASSERT
      expect(actual).toBe('a\r\nb\r\ndist/\r\n');
    });

    it('removes a line from a CRLF file and keeps CRLF', () => {
      // ARRANGE
      const existing = 'a\r\ndist/\r\nb\r\n';
      // ACT
      const actual = inject(line, existing, undefined);
      // ASSERT
      expect(actual).toBe('a\r\nb\r\n');
    });

    it('appends after a file with no trailing newline', () => {
      // ARRANGE
      const existing = 'a';
      // ACT
      const actual = inject(line, existing, 'dist/');
      // ASSERT
      expect(actual).toBe('a\ndist/\n');
    });

    it('finds a line in a CRLF file', () => {
      // ARRANGE
      const existing = 'a\r\ndist/\r\n';
      // ACT
      const actual = extract(line, existing);
      // ASSERT
      expect(actual).toBe('dist/');
    });
  });
});
