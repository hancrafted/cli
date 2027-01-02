import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { compose } from './compose.impure.ts';
import { execute } from './execute.impure.ts';

const cwd = '/project' as AbsolutePath;
const GOOD = { command: 'npm run b', path: 'dist/tool' };

const configWith = (ciBinary: typeof GOOD): string =>
  `init: ${JSON.stringify({ integrations: ['github-ci'], ciBinary })}\n`;

function recording(fs: Fs): { readonly fs: Fs; readonly changes: string[] } {
  const changes: string[] = [];
  const write: Fs['write'] = (path, ...rest) => {
    changes.push(path);
    fs.write(path, ...rest);
  };
  const remove: Fs['remove'] = (path) => {
    changes.push(path);
    fs.remove(path);
  };
  return { fs: { ...fs, write, remove }, changes };
}

const answerOf = (args: readonly string[]): string => {
  if (args[0] === 'check-ref-format') return args[2];
  return args[1] === '--is-inside-work-tree' ? 'true' : '';
};

async function runWith(ciBinary: typeof GOOD, command: 'init' | 'update') {
  const memory = memoryPorts({
    files: { [`${cwd}/hancrafted.config.yaml`]: configWith(ciBinary), [`${cwd}/package.json`]: '{}' },
    respond: ({ args }) => ({ code: 0, stdout: answerOf(args), stderr: '', milliseconds: 0 }),
  });
  const { fs, changes } = recording(memory.fs);
  const ports = { ...memory, fs, assets: treeAssets(sourceTreeRoot()) };
  const printed: string[] = [];
  const io = { out: () => {}, err: (text: string) => void printed.push(text), readStdin: async () => '' };
  const argv = command === 'init' ? ['init', '--yes'] : ['update', '--adopt'];
  const outcome = await execute(argv, {
    cwd,
    fs,
    io,
    commandsWith: (setup) => compose(ports, cwd, setup),
    useExitCodes: () => {},
  });
  return { outcome, changes, err: printed.join('') };
}

const BAD = [
  ['path', { ...GOOD, path: '../outside' }],
  ['path', { ...GOOD, path: 'dist/${{ env.X }}' }],
  ['path', { ...GOOD, path: 'dist/*' }],
  ['path', { ...GOOD, path: 'dist/.' }],
  ['command', { ...GOOD, command: 'echo ${{ github.head_ref }}' }],
] as const;

describe('success cases', () => {
  it('lets init write a workflow that builds the binary as the config says', async () => {
    // ARRANGE
    const binary = GOOD;
    // ACT
    const actual = await runWith(binary, 'init');
    // ASSERT
    expect(actual.outcome).toBe('succeeded');
    expect(actual.changes).toContain(`${cwd}/.github/workflows/ci.yml`);
  });
});

describe('failure cases', () => {
  it.each(BAD)('init refuses the %s in %j and changes no file', async (key, binary) => {
    // ARRANGE
    const named = `hancrafted.config.yaml:1: init.ciBinary.${key}`;
    // ACT
    const actual = await runWith(binary, 'init');
    // ASSERT
    expect(actual).toEqual({ outcome: 'invalidCall', changes: [], err: expect.stringContaining(named) });
  });
});

describe('edge cases', () => {
  it.each(BAD)('update refuses the %s in %j as well', async (key, binary) => {
    // ARRANGE
    const named = `hancrafted.config.yaml:1: init.ciBinary.${key}`;
    // ACT
    const actual = await runWith(binary, 'update');
    // ASSERT
    expect(actual).toEqual({ outcome: 'invalidCall', changes: [], err: expect.stringContaining(named) });
  });
});
