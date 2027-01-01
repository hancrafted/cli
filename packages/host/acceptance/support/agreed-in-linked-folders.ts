import { type Agreed, belowRoot, text, throughALinkedFolder } from './agreed.ts';

const INSIDE_THE_LINKED_FOLDER: readonly Agreed[] = [
  {
    title: 'reads a file through a linked folder as text and as bytes',
    answer: ({ ports: { fs }, at }) => [fs.read(at('linked/inner.txt')), fs.readBytes(at('linked/inner.txt'))],
    expected: [text('inner'), new Uint8Array([105, 110, 110, 101, 114])],
  },
  {
    title: 'lists a folder that is inside a linked folder',
    answer({ ports: { fs }, at }) {
      fs.makeDirectory(at('folder/deep'), true);
      fs.write(at('folder/deep/file.txt'), 'x');
      return fs.list(at('linked/deep'));
    },
    expected: [{ name: 'file.txt', kind: 'file' }],
  },
  {
    title: 'knows the kind and the real path of a file in a linked folder',
    answer: (world) => {
      const { ports, at } = world;
      const path = at('linked/inner.txt');
      return [ports.fs.kindOf(path, false), belowRoot(world, ports.fs.realPath(path))];
    },
    expected: ['file', 'folder/inner.txt'],
  },
  {
    title: 'knows the date of a file in a linked folder',
    answer: ({ ports: { fs }, at }) =>
      fs.modifiedAt(at('folder/inner.txt')) === (fs.modifiedAt(at('linked/inner.txt')) ?? 'no date'),
    expected: true,
  },
  {
    title: 'reads the target of a link in a linked folder',
    answer({ ports: { fs }, at }) {
      fs.link('inner.txt', at('folder/link'));
      return fs.readLink(at('linked/link'));
    },
    expected: 'inner.txt',
  },
  {
    title: 'follows a link whose target goes through a linked folder',
    answer({ ports: { fs }, at }) {
      fs.link('linked/inner.txt', at('second'));
      return fs.read(at('second'));
    },
    expected: text('inner'),
  },
  {
    title: 'writes a file into the folder behind the link',
    answer({ ports: { fs }, at }) {
      fs.write(at('linked/made.txt'), 'made');
      return fs.read(at('folder/made.txt'));
    },
    expected: text('made'),
  },
  {
    title: 'makes folders in the folder behind the link',
    answer({ ports: { fs }, at }) {
      fs.makeDirectory(at('linked/one'), true);
      fs.makeDirectory(at('linked/two/deep'), false);
      return [fs.kindOf(at('folder/one'), false), fs.kindOf(at('folder/two/deep'), false)];
    },
    expected: ['directory', 'directory'],
  },
  {
    title: 'makes a link in the folder behind the link',
    answer({ ports: { fs }, at }) {
      fs.link('inner.txt', at('linked/link'));
      return fs.read(at('folder/link'));
    },
    expected: text('inner'),
  },
  {
    title: 'removes a file in the folder behind the link',
    answer({ ports: { fs }, at }) {
      fs.remove(at('linked/inner.txt'));
      return fs.list(at('folder'));
    },
    expected: [],
  },
  {
    title: 'renames a file out of a linked folder',
    answer: ({ ports: { fs }, at }) => [fs.rename(at('linked/inner.txt'), at('out.txt')), fs.read(at('out.txt'))],
    expected: ['renamed', text('inner')],
  },
  {
    title: 'renames a file into the folder behind the link',
    answer: ({ ports: { fs }, at }) => [fs.rename(at('note.txt'), at('linked/in.txt')), fs.read(at('folder/in.txt'))],
    expected: ['renamed', text('hello')],
  },
];

export const LINKED_FOLDER: readonly Agreed[] = INSIDE_THE_LINKED_FOLDER.map((agreed) => ({
  ...agreed,
  answer: throughALinkedFolder(agreed.answer),
}));
