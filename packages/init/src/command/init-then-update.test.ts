import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONFIG } from '../config/project-setup.testing.ts';
import { cwd, startEachTestFromCurrent, useCopyOf } from '../update/testing/case-repository.impure.ts';
import { commitAll, read, write } from '../update/testing/project-files.impure.ts';
import { drive, runUpdate } from '../update/testing/update-run.impure.ts';

startEachTestFromCurrent();

const MANIFEST = '.hancrafted/manifest.json';
const TYPESCRIPT = `"json:package.json#/devDependencies/typescript"`;

function startWith({ typescript, config }: { typescript?: string; config?: string }): void {
  useCopyOf('current');
  for (const name of readdirSync(cwd).filter((entry) => entry !== '.git')) rmSync(join(cwd, name), { recursive: true });
  const devDependencies = typescript === undefined ? {} : { typescript };
  write(cwd, 'package.json', `${JSON.stringify({ name: 'mine', devDependencies }, null, 2)}\n`);
  if (config !== undefined) write(cwd, CONFIG, config);
  commitAll(cwd);
}

async function checkAfterInit(integrations: string) {
  const init = await drive({ command: 'init', cwd, argv: [`--integrations=${integrations}`] }, {});
  if (init.code !== 'succeeded') throw new Error(init.err);
  commitAll(cwd);
  const update = await runUpdate(cwd, ['--check'], {});
  return { init: init.code, update: update.code, out: update.out };
}

const IN_STEP = { init: 'succeeded', update: 'succeeded', out: expect.stringContaining('update: already at') };

describe('success cases', () => {
  it.each(['5.9.0', '^6.0.0', '~7.0.0', '^8.0.0'])(
    'leaves update nothing to do in a project that had TypeScript %s',
    async (typescript) => {
      // ARRANGE
      startWith({ typescript });
      // ACT
      const actual = await checkAfterInit('knip');
      // ASSERT
      expect(actual).toEqual(IN_STEP);
      expect(read(cwd, MANIFEST)).toContain(TYPESCRIPT);
    },
  );
});

describe('failure cases', () => {
  it('still finds a file that somebody changed after init', async () => {
    // ARRANGE
    startWith({ typescript: '~7.0.0' });
    await checkAfterInit('knip');
    write(cwd, '.npmrc', read(cwd, '.npmrc').replace('save-prefix=~', 'save-prefix=^'));
    // ACT
    const actual = await runUpdate(cwd, ['--check'], {});
    // ASSERT
    expect(actual.code).toBe('answeredNo');
  });
});

describe('edge cases', () => {
  it.each([
    ['names no choice', 'project:\n  baseBranch: main\n'],
    ['names some choices', 'init:\n  lintRules: [complexity]\n'],
  ])('leaves update nothing to do after init over a config that %s', async (_name, config) => {
    // ARRANGE
    startWith({ config });
    // ACT
    const actual = await checkAfterInit('knip');
    // ASSERT
    expect(actual).toEqual(IN_STEP);
    expect(read(cwd, MANIFEST)).not.toContain('#/verify/gitHooks');
  });

  it('keeps the folders of the suites that the config names, in init and in update', async () => {
    // ARRANGE
    startWith({ config: 'evals:\n  suiteFolders: [suites/, shop/suites/]\n' });
    // ACT
    const actual = await checkAfterInit('evals,evals-manual');
    // ASSERT
    expect(actual).toEqual(IN_STEP);
    expect(read(cwd, '.gitignore')).toContain('shop/suites/*/results/');
  });
});
