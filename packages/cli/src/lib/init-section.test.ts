import { createConfig } from '@hancrafted/config';
import { INIT_SECTION } from '@hancrafted/init';
import type { FsRead } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

async function initOf(text: string | undefined) {
  const readAt = async (): Promise<FsRead> => (text === undefined ? { kind: 'missing' } : { kind: 'text', text });
  const reading = await createConfig([INIT_SECTION]).read(undefined, readAt);
  return reading.kind === 'resolved' ? reading.value.init : reading.lines;
}

const binary = (command: unknown, path: unknown): string => `init: ${JSON.stringify({ ciBinary: { command, path } })}`;

describe('success cases', () => {
  it('reads the three choices of the setup', async () => {
    // ARRANGE
    const ciBinary = { command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' };
    const choices = { integrations: ['archgate', 'evals'], lintRules: ['complexity'], ciBinary };
    // ACT
    const actual = await initOf(JSON.stringify({ init: choices }));
    // ASSERT
    expect(actual).toEqual(choices);
  });
});

describe('failure cases', () => {
  it.each([
    ['an id of an older release', 'init: { integrations: [eval] }', 'evals'],
    ['an unknown lint rule', 'init: { lintRules: [nope] }', 'complexity'],
    ['a misspelt key', 'init: { integration: [] }', 'integrations'],
    ['a text for the binary', 'init: { ciBinary: npm run b }', 'init.ciBinary'],
    ['an absolute path', binary('npm run b', '/dist/tool'), 'is absolute'],
    ['a windows absolute path', binary('npm run b', 'C:\\dist\\tool'), 'is absolute'],
    ['a path that leaves the root', binary('npm run b', 'dist/../../tool'), 'leaves the project'],
    ['a path that ends in a dot', binary('npm run b', 'dist/.'), 'is a folder'],
    ['a folder path', binary('npm run b', 'dist/'), 'is a folder'],
    ['a path that holds an expression', binary('npm run b', 'dist/${{ env.X }}'), 'expression'],
    ['a path with a star', binary('npm run b', 'dist/*'), 'one file'],
    ['an empty path', binary('npm run b', ''), 'init.ciBinary.path'],
    ['a command that holds an expression', binary('echo ${{ github.head_ref }}', 'dist/tool'), 'expression'],
    ['a command over two lines', binary('a\nb', 'dist/tool'), 'one line'],
    ['a number for the command', binary(3, 'dist/tool'), 'init.ciBinary.command'],
  ])('refuses %s', async (_name, text, expected) => {
    // ARRANGE
    const line = expect.stringMatching(/^hancrafted\.config\.yaml:1: init/);
    // ACT
    const actual = await initOf(text);
    // ASSERT
    expect(actual).toEqual([line]);
    expect(actual).toEqual([expect.stringContaining(expected)]);
  });
});

describe('edge cases', () => {
  it('leaves each missing choice open, because update reads it from the project', async () => {
    // ARRANGE
    const text = 'init: {}';
    // ACT
    const actual = await initOf(text);
    // ASSERT
    expect(actual).toEqual({ integrations: undefined, lintRules: undefined, ciBinary: undefined });
  });
});
