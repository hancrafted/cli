import { describe, expect, it } from 'vitest';
import type { AbsolutePath } from '@hancrafted/kernel';
import { ADAPTERS, realWorld } from './support/adapters.ts';

const TOLERANCE_MILLISECONDS = 5_000;

const coded = (code: string) => expect.objectContaining({ code });

describe('success cases', () => {
  describe.each(ADAPTERS)('%s files', (_name, make) => {
    it('reads a file as text and as bytes, directly and through a link', () => {
      // ARRANGE
      const { ports, at } = make();
      const paths = [at('note.txt'), at('link.txt')];
      const text = { kind: 'text', text: 'hello' };
      const bytes = new Uint8Array([104, 101, 108, 108, 111]);

      // ACT
      const read = paths.map((path) => [ports.fs.read(path), ports.fs.readBytes(path)]);

      // ASSERT
      expect(read).toEqual([
        [text, bytes],
        [text, bytes],
      ]);
    });

    it('lists a folder by name and does not follow the links in it', () => {
      // ARRANGE
      const { ports, root } = make();
      const expected = [
        { name: 'folder', kind: 'directory' },
        { name: 'link.txt', kind: 'symlink' },
        { name: 'node_modules', kind: 'directory' },
        { name: 'note.txt', kind: 'file' },
      ];

      // ACT
      const listed = ports.fs.list(root);

      // ASSERT
      expect(listed).toEqual(expected);
    });

    it('writes a file, replaces it and leaves nothing else in the folder', () => {
      // ARRANGE
      const { ports, at } = make();
      const expected = [
        { name: 'inner.txt', kind: 'file' },
        { name: 'made.txt', kind: 'file' },
      ];

      // ACT
      ports.fs.write(at('folder/made.txt'), 'first');
      ports.fs.write(at('folder/made.txt'), 'second');

      // ASSERT
      expect(ports.fs.read(at('folder/made.txt'))).toEqual({ kind: 'text', text: 'second' });
      expect(ports.fs.list(at('folder'))).toEqual(expected);
    });

    it('makes a file executable when asked, and keeps that when the file is rewritten', () => {
      // ARRANGE
      const { ports, at, mayExecute } = make();
      const executable = 0o755;

      // ACT
      ports.fs.write(at('hook'), 'first', executable);
      ports.fs.write(at('hook'), 'second');
      ports.fs.write(at('plain'), 'text');

      // ASSERT
      expect([mayExecute('hook'), mayExecute('plain')]).toEqual([true, false]);
      expect(ports.fs.read(at('hook'))).toEqual({ kind: 'text', text: 'second' });
    });

    it('renames a file, and a folder with what it holds', () => {
      // ARRANGE
      const { ports, at } = make();

      // ACT
      const answers = [
        ports.fs.rename(at('note.txt'), at('folder/moved.txt')),
        ports.fs.rename(at('folder'), at('renamed')),
      ];

      // ASSERT
      expect(answers).toEqual(['renamed', 'renamed']);
      expect(ports.fs.read(at('renamed/moved.txt'))).toEqual({ kind: 'text', text: 'hello' });
      expect(ports.fs.read(at('renamed/inner.txt'))).toEqual({ kind: 'text', text: 'inner' });
      expect([ports.fs.kindOf(at('note.txt'), false), ports.fs.kindOf(at('folder'), false)]).toEqual([
        undefined,
        undefined,
      ]);
    });

    it('makes nested folders once and removes a folder with all it holds', () => {
      // ARRANGE
      const { ports, at } = make();

      // ACT
      const answers = [
        ports.fs.makeDirectory(at('new/deep'), false),
        ports.fs.makeDirectory(at('new/deep'), false),
        ports.fs.makeDirectory(at('new/exclusive'), true),
        ports.fs.makeDirectory(at('new/exclusive'), true),
      ];
      ports.fs.write(at('new/deep/file.txt'), 'x');
      ports.fs.remove(at('new'));

      // ASSERT
      expect(answers).toEqual(['made', 'exists', 'made', 'exists']);
      expect(ports.fs.kindOf(at('new'), false)).toBeUndefined();
      expect(ports.fs.kindOf(at('new/deep/file.txt'), false)).toBeUndefined();
      expect(ports.fs.kindOf(at('note.txt'), false)).toBe('file');
    });

    it('links to a relative target, which counts from the folder of the link', () => {
      // ARRANGE
      const { ports, at } = make();
      const target = '../note.txt';

      // ACT
      ports.fs.link(target, at('folder/up.txt'));

      // ASSERT
      expect(ports.fs.readLink(at('folder/up.txt'))).toBe(target);
      expect(ports.fs.realPath(at('folder/up.txt'))).toBe(at('note.txt'));
      expect(ports.fs.read(at('folder/up.txt'))).toEqual({ kind: 'text', text: 'hello' });
      expect([ports.fs.kindOf(at('folder/up.txt'), false), ports.fs.kindOf(at('folder/up.txt'), true)]).toEqual([
        'symlink',
        'file',
      ]);
    });

    it('hands out an empty temporary folder of its own on every call', () => {
      // ARRANGE
      const { ports } = make();
      const nothing: unknown[] = [];

      // ACT
      const folders = [ports.fs.makeTemporaryDirectory('keep-'), ports.fs.makeTemporaryDirectory('keep-')];
      const listed = folders.map((folder) => ports.fs.list(folder));
      for (const folder of folders) ports.fs.remove(folder);

      // ASSERT
      expect(listed).toEqual([nothing, nothing]);
      expect(folders[0]).not.toBe(folders[1]);
      expect(folders[0]).toMatch(/\/keep-[^/]+$/);
    });

    it('dates a file by its last write, on the clock of the same ports', () => {
      // ARRANGE
      const { ports, at } = make();
      const now = ports.clock.now();

      // ACT
      ports.fs.write(at('dated.txt'), 'x');
      const modified = ports.fs.modifiedAt(at('dated.txt')) ?? 0;

      // ASSERT
      expect(Math.abs(modified - now)).toBeLessThan(TOLERANCE_MILLISECONDS);
    });
  });
});

describe('failure cases', () => {
  describe.each(ADAPTERS)('%s files', (_name, make) => {
    it('answers for a path that does not exist instead of throwing', () => {
      // ARRANGE
      const { ports, at } = make();
      const { fs } = ports;
      const absent = at('absent');

      // ACT
      const read = fs.read(absent);
      const others = [
        fs.readBytes(absent),
        fs.list(absent),
        fs.kindOf(absent, true),
        fs.realPath(absent),
        fs.readLink(absent),
        fs.modifiedAt(absent),
      ];

      // ASSERT
      expect(read).toEqual({ kind: 'missing' });
      expect(others.filter((answer) => answer !== undefined)).toEqual([]);
    });

    it('tells a folder that is read as a file from a missing one, and lists no file', () => {
      // ARRANGE
      const { ports, at } = make();

      // ACT
      const read = ports.fs.read(at('folder'));
      const others = [
        ports.fs.readBytes(at('folder')),
        ports.fs.list(at('note.txt')),
        ports.fs.readLink(at('note.txt')),
      ];

      // ASSERT
      expect(read).toEqual({ kind: 'failed', code: 'EISDIR' });
      expect(others).toEqual([undefined, undefined, undefined]);
    });

    it('throws ENOENT when the folder of the target is missing, and makes nothing', () => {
      // ARRANGE
      const { ports, at } = make();
      const { fs } = ports;

      // ACT
      const attempts = [
        () => fs.write(at('absent/file.txt'), 'x'),
        () => fs.makeDirectory(at('absent/folder'), true),
        () => fs.link('x', at('absent/link')),
        () => fs.rename(at('note.txt'), at('absent/note.txt')),
      ];

      // ASSERT
      for (const attempt of attempts) expect(attempt).toThrow(coded('ENOENT'));
      expect(fs.kindOf(at('absent'), false)).toBeUndefined();
      expect(fs.read(at('note.txt'))).toEqual({ kind: 'text', text: 'hello' });
    });

    it('never renames or links over something that exists, an empty folder included', () => {
      // ARRANGE
      const { ports, at } = make();
      const { fs } = ports;
      fs.makeDirectory(at('empty'), true);

      // ACT
      const answers = [
        fs.rename(at('note.txt'), at('folder/inner.txt')),
        fs.rename(at('folder'), at('empty')),
        fs.rename(at('absent'), at('new')),
      ];
      const link = () => fs.link('folder/inner.txt', at('note.txt'));

      // ASSERT
      expect(answers).toEqual(['exists', 'exists', 'missing']);
      expect(link).toThrow(coded('EEXIST'));
      expect(fs.read(at('note.txt'))).toEqual({ kind: 'text', text: 'hello' });
      expect(fs.read(at('folder/inner.txt'))).toEqual({ kind: 'text', text: 'inner' });
      expect(fs.list(at('empty'))).toEqual([]);
    });
  });

  it('leaves nothing behind when the real files refuse a write', () => {
    // ARRANGE
    const { ports, root, at } = realWorld();
    const before = ports.fs.list(root);

    // ACT
    const attempt = () => ports.fs.write(at('folder'), 'x');

    // ASSERT
    expect(attempt).toThrow();
    expect(ports.fs.list(root)).toEqual(before);
  });
});

describe('edge cases', () => {
  describe.each(ADAPTERS)('%s files', (_name, make) => {
    it('sees a link whose target is missing as a link to nothing', () => {
      // ARRANGE
      const { ports, at } = make();
      const { fs } = ports;
      const target = 'nowhere.txt';

      // ACT
      fs.link(target, at('dangling'));

      // ASSERT
      expect([fs.kindOf(at('dangling'), false), fs.kindOf(at('dangling'), true)]).toEqual(['symlink', undefined]);
      expect(fs.read(at('dangling'))).toEqual({ kind: 'missing' });
      expect([fs.readLink(at('dangling')), fs.realPath(at('dangling'))]).toEqual([target, undefined]);
    });

    it('removes a link and not what it points at, and accepts a path that is already gone', () => {
      // ARRANGE
      const { ports, at } = make();
      ports.fs.link('folder', at('folder-link'));

      // ACT
      ports.fs.remove(at('folder-link'));
      ports.fs.remove(at('folder-link'));

      // ASSERT
      expect(ports.fs.kindOf(at('folder-link'), false)).toBeUndefined();
      expect(ports.fs.read(at('folder/inner.txt'))).toEqual({ kind: 'text', text: 'inner' });
    });

    it('keeps line endings and letters outside ASCII as they are', () => {
      // ARRANGE
      const { ports, at } = make();
      const path: AbsolutePath = at('letters.txt');
      const text = 'é\r\n';
      const bytes = new Uint8Array([0xc3, 0xa9, 0x0d, 0x0a]);

      // ACT
      ports.fs.write(path, text);

      // ASSERT
      expect(ports.fs.read(path)).toEqual({ kind: 'text', text });
      expect(ports.fs.readBytes(path)).toEqual(bytes);
    });
  });
});
