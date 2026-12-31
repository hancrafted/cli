import type { AbsolutePath, ProcessEnvironment, ProcessRequest } from '@hancrafted/kernel';
import type { World } from './adapters.ts';
import { type Agreed, belowRoot, text, throughALinkedFolder } from './agreed.ts';

const A_MOMENT = 50;
function errorCodeOf(attempt: () => unknown): string {
  try {
    attempt();
  } catch (error) {
    return error instanceof Error && 'code' in error ? String(error.code) : 'no code';
  }
  return 'nothing thrown';
}

const spelled = ({ root }: World, path: string): AbsolutePath => `${root}/${path}` as AbsolutePath;

const shell = (cwd: AbsolutePath, more: Partial<ProcessRequest> = {}): ProcessRequest => ({
  command: '/bin/sh',
  args: ['-c', 'exit 0'],
  cwd,
  environment: {} as ProcessEnvironment,
  output: 'capture',
  ...more,
});

export const TOOLS_AND_PROCESSES: readonly Agreed[] = [
  {
    title: 'finds a tool of the project that is a link, as npm installs it',
    answer(world) {
      const { ports, root, at } = world;
      ports.fs.write(at('tool.js'), '#!/bin/sh\n', 0o755);
      ports.fs.link('../../tool.js', at('node_modules/.bin/tool'));
      return belowRoot(world, ports.proc.which('tool', root));
    },
    expected: 'node_modules/.bin/tool',
  },
  {
    title: 'finds a tool of the project when the project folder is a link',
    answer(world) {
      const { ports, at } = world;
      ports.fs.link('.', at('project'));
      return belowRoot(world, ports.proc.which('sh', at('project')));
    },
    expected: 'project/node_modules/.bin/sh',
  },
  {
    title: 'says that a time limit was not hit',
    answer: async ({ ports, root }) => (await ports.proc.run(shell(root, { timeoutMilliseconds: 60_000 }))).timedOut,
    expected: false,
  },
];

export const REFUSED: readonly Agreed[] = [
  {
    title: 'refuses to write a file onto a folder and keeps the folder',
    answer: ({ ports: { fs }, at }) => [
      errorCodeOf(() => fs.write(at('folder'), 'x')),
      fs.kindOf(at('folder'), false),
      fs.read(at('folder/inner.txt')),
    ],
    expected: ['EISDIR', 'directory', text('inner')],
  },
  {
    title: 'refuses to write a file below a file',
    answer: ({ ports: { fs }, at }) => errorCodeOf(() => fs.write(at('note.txt/below'), 'x')),
    expected: 'ENOTDIR',
  },
  {
    title: 'refuses to make a folder below a file',
    answer: ({ ports: { fs }, at }) =>
      [true, false].map((exclusive) => errorCodeOf(() => fs.makeDirectory(at('note.txt/below'), exclusive))),
    expected: ['ENOTDIR', 'ENOTDIR'],
  },
  {
    title: 'refuses to make a link below a file',
    answer: ({ ports: { fs }, at }) => errorCodeOf(() => fs.link('x', at('note.txt/below'))),
    expected: 'ENOTDIR',
  },
  {
    title: 'refuses to rename a folder to a place below a file',
    answer: ({ ports: { fs }, at }) => errorCodeOf(() => fs.rename(at('folder'), at('note.txt/below'))),
    expected: 'ENOTDIR',
  },
  {
    title: 'refuses to rename a folder into itself',
    answer: ({ ports: { fs }, at }) => errorCodeOf(() => fs.rename(at('folder'), at('folder/inside'))),
    expected: 'EINVAL',
  },
  {
    title: 'refuses to write below a link to nothing',
    answer({ ports: { fs }, at }) {
      fs.link('nowhere', at('dangling'));
      return errorCodeOf(() => fs.write(at('dangling/file.txt'), 'x'));
    },
    expected: 'ENOENT',
  },
  {
    title: 'tells a path below a file from a missing one',
    answer: ({ ports: { fs }, at }) => fs.read(at('note.txt/below')),
    expected: { kind: 'failed', code: 'ENOTDIR' },
  },
  {
    title: 'tells links that point at each other from a missing file',
    answer({ ports: { fs }, at }) {
      fs.link('second', at('first'));
      fs.link('first', at('second'));
      return fs.read(at('first'));
    },
    expected: { kind: 'failed', code: 'ELOOP' },
  },
  {
    title: 'finds no tool in a file that nobody may execute',
    answer({ ports, root, at }) {
      ports.fs.write(at('node_modules/.bin/plain'), '#!/bin/sh\n', 0o644);
      return ports.proc.which('plain', root);
    },
    expected: undefined,
  },
  ...(
    [
      ['make a link', ({ ports: { fs }, at }) => errorCodeOf(() => fs.link('x', at('linked/inner.txt'))), 'EEXIST'],
      ['rename', ({ ports: { fs }, at }) => fs.rename(at('note.txt'), at('linked/inner.txt')), 'exists'],
      ['make a folder', ({ ports: { fs }, at }) => fs.makeDirectory(at('linked/inner.txt'), true), 'exists'],
    ] satisfies [string, Agreed['answer'], string][]
  ).map(([action, answer, expected]) => ({
    title: `does not ${action} over a file in a linked folder`,
    answer: throughALinkedFolder(answer),
    expected,
  })),
];

export const SPELLINGS_LINKS_AND_DATES: readonly Agreed[] = [
  {
    title: 'takes a path with a dot, two dots or two slashes for the file that it means',
    answer: (world) =>
      ['./note.txt', 'folder/../note.txt', 'folder//inner.txt'].map((path) =>
        world.ports.fs.read(spelled(world, path)),
      ),
    expected: [text('hello'), text('hello'), text('inner')],
  },
  {
    title: 'takes a folder with a slash at its end for the folder',
    answer: (world) => world.ports.fs.list(spelled(world, 'folder/')),
    expected: [{ name: 'inner.txt', kind: 'file' }],
  },
  {
    title: 'follows a chain of ten links',
    answer({ ports: { fs }, at }) {
      fs.link('note.txt', at('link-1'));
      for (let link = 2; link <= 10; link += 1) fs.link(`link-${link - 1}`, at(`link-${link}`));
      return fs.read(at('link-10'));
    },
    expected: text('hello'),
  },
  {
    title: 'keeps a file executable that is rewritten through a link',
    answer({ ports: { fs }, at, mayExecute }) {
      fs.write(at('hook'), 'first', 0o755);
      fs.link('hook', at('hook-link'));
      fs.write(at('hook-link'), 'second');
      return mayExecute('hook-link');
    },
    expected: true,
  },
  {
    title: 'has no date for a link to nothing',
    answer({ ports: { fs }, at }) {
      fs.link('nowhere', at('dangling'));
      return fs.modifiedAt(at('dangling'));
    },
    expected: undefined,
  },
  {
    title: 'dates a link by the file behind it',
    async answer({ ports: { fs, clock }, at }) {
      await clock.sleep(A_MOMENT);
      fs.write(at('note.txt'), 'later');
      return fs.modifiedAt(at('link.txt')) === fs.modifiedAt(at('note.txt'));
    },
    expected: true,
  },
  {
    title: 'dates a folder by the last file that was added to it',
    async answer({ ports: { fs, clock }, at }) {
      const before = fs.modifiedAt(at('folder')) ?? 0;
      await clock.sleep(A_MOMENT);
      fs.write(at('folder/added.txt'), 'x');
      return (fs.modifiedAt(at('folder')) ?? 0) > before;
    },
    expected: true,
  },
];
