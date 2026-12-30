import { existsSync, globSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPOSITORY, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { editText, readText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const ASSETS = ['packages/adr/packs/zebra.txt', 'packages/host/assets/zebra.txt', 'packages/init/assets/zebra.txt'];
const filesIn = (assets: readonly string[]): Record<string, string> =>
  Object.fromEntries(assets.map((path) => [path, 'stripes\n']));
const graderKitFile = (folder: string): string =>
  globSync('packages/init/assets/grader-kit/**/*.asset', { cwd: folder }).toSorted()[0] ?? '';

describe('success cases', () => {
  it('releases with scripts and files that exist', () => {
    // ARRANGE
    const workflow = readText(REPOSITORY, '.github/workflows/release.yml');
    const { scripts } = JSON.parse(readText(REPOSITORY, 'package.json')) as { scripts: Record<string, string> };

    // ACT
    const names = [...workflow.matchAll(/npm run (?:-s )?([\w:-]+)/g)].map(([, name = '']) => name);
    const paths = [...workflow.matchAll(/(?:scripts|tooling|packages)\/[\w./-]+\.\w+/g)].map(([path]) => path);

    // ASSERT
    expect(names).toContain('gate');
    expect(paths).toContainEqual(expect.stringMatching(/install\.sh$/));
    expect(names.filter((name) => scripts[name] === undefined)).toEqual([]);
    expect(paths.filter((path) => !existsSync(join(REPOSITORY, path)))).toEqual([]);
  });

  it('accepts the committed list of assets and the committed grader kit', () => {
    // ARRANGE
    const cwd = repositoryCopy();

    // ACT
    const outcomes = ['gen:embedded:check', 'gen:grader-kit:check'].map((name) => runScript(name, { cwd }));

    // ASSERT
    expect(outcomes.map(({ status }) => status)).toEqual([0, 0]);
  });

  it('takes a new asset into the binary once the list is written again', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, filesIn(ASSETS));

    // ACT
    const generated = runScript('gen:embedded', { cwd });
    const checked = runScript('gen:embedded:check', { cwd });

    // ASSERT
    expect([generated.status, checked.status]).toEqual([0, 0]);
  });

  it('writes a grader kit file back to its source after a hand edit', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = graderKitFile(cwd);
    const committed = readText(cwd, path);
    editText(cwd, path, (text) => `${text}zebra\n`);

    // ACT
    const outcome = runScript('gen:grader-kit', { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(readText(cwd, path)).toBe(committed);
  });
});

describe('failure cases', () => {
  it('names each asset that the binary would lack, and the command that adds it', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, filesIn(ASSETS));

    // ACT
    const outcome = runScript('gen:embedded:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    for (const path of ASSETS) expect(outcome.stderr).toContain(path);
    expect(outcome.stderr).toContain('npm run gen:embedded');
  });

  it('names a grader kit file that differs from its source, and the command that writes it', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = graderKitFile(cwd);
    editText(cwd, path, (text) => `${text}zebra\n`);

    // ACT
    const outcome = runScript('gen:grader-kit:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(path);
    expect(outcome.stderr).toContain('npm run gen:grader-kit');
  });
});

describe('edge cases', () => {
  it('names an asset that is listed but gone', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = 'packages/init/assets/zebra.txt';
    writeFiles(cwd, filesIn([path]));
    const listed = runScript('gen:embedded', { cwd });
    rmSync(join(cwd, path));

    // ACT
    const outcome = runScript('gen:embedded:check', { cwd });

    // ASSERT
    expect(listed.status).toBe(0);
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(path);
  });

  it('keeps the ADRs of an unreleased pack out of the binary', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const [adr = ''] = globSync('packages/adr/packs/adrs/HMOD-001-*.md', { cwd });
    editText(cwd, 'packages/adr/packs/packs.json', (text) =>
      text.replace('"id": "hmod",', '"id": "hmod",\n      "unreleased": true,'),
    );

    // ACT
    const outcome = runScript('gen:embedded:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(adr);
  });

  it('names a grader kit file that no source asks for', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = 'packages/init/assets/grader-kit/zebra.ts.asset';
    writeFiles(cwd, filesIn([path]));

    // ACT
    const outcome = runScript('gen:grader-kit:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(path);
  });
});
