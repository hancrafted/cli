import { existsSync, globSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPOSITORY, writeFiles } from '../../suites/acceptance/support/hancrafted.ts';
import { ASSET_FOLDERS, FIRST_OPTIONAL_ADR, GRADER_KIT, PACK_LIST } from '../../suites/acceptance/support/places.ts';
import { editText, readText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

interface PackList {
  readonly packs: { adrs: string[]; unreleased?: boolean }[];
}

const NEW_ASSETS = ASSET_FOLDERS.map((folder) => `${folder}/zebra.txt`);
const filesIn = (assets: readonly string[]): Record<string, string> =>
  Object.fromEntries(assets.map((path) => [path, 'stripes\n']));
const graderKitFiles = (cwd: string): string[] => globSync(`${GRADER_KIT}/**/*.asset`, { cwd }).toSorted();

function holdBackThePackOf(adr: string, text: string): string {
  const list = JSON.parse(text) as PackList;
  for (const pack of list.packs) if (pack.adrs.some((id) => adr.includes(id))) pack.unreleased = true;
  return JSON.stringify(list, null, 2);
}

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

  it('accepts the committed files, and new assets and a hand-edited grader kit once both are written again', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const checks = ['gen:embedded:check', 'gen:grader-kit:check'];
    const [path = ''] = graderKitFiles(cwd);
    const committed = readText(cwd, path);
    const before = checks.map((name) => runScript(name, { cwd }));
    editText(cwd, path, (text) => `${text}zebra\n`);
    writeFiles(cwd, filesIn(NEW_ASSETS));

    // ACT
    const generated = ['gen:grader-kit', 'gen:embedded'].map((name) => runScript(name, { cwd }));
    const after = checks.map((name) => runScript(name, { cwd }));

    // ASSERT
    expect([...before, ...generated, ...after].map(({ status }) => status)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(readText(cwd, path)).toBe(committed);
  });
});

describe('failure cases', () => {
  it('names each asset that the binary would lack, and the command that adds it', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, filesIn(NEW_ASSETS));

    // ACT
    const outcome = runScript('gen:embedded:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    for (const path of NEW_ASSETS) expect(outcome.stderr).toContain(path);
    expect(outcome.stderr).toContain('npm run gen:embedded');
  });

  it('names each grader kit file that was edited, is gone or has no source, and the command that writes them', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const [edited = '', gone = ''] = graderKitFiles(cwd);
    const surplus = `${GRADER_KIT}/zebra.ts.asset`;
    editText(cwd, edited, (text) => `${text}zebra\n`);
    rmSync(join(cwd, gone));
    writeFiles(cwd, filesIn([surplus]));

    // ACT
    const outcome = runScript('gen:grader-kit:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    for (const path of [edited, gone, surplus]) expect(outcome.stderr).toContain(path);
    expect(outcome.stderr).toContain('npm run gen:grader-kit');
  });
});

describe('edge cases', () => {
  it('names an asset that is listed but gone, and the ADRs of a pack that is not released', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const [path = ''] = NEW_ASSETS;
    const [adr = 'no ADR found'] = globSync(FIRST_OPTIONAL_ADR, { cwd });
    writeFiles(cwd, filesIn([path]));
    const listed = runScript('gen:embedded', { cwd });
    rmSync(join(cwd, path));
    editText(cwd, PACK_LIST, (text) => holdBackThePackOf(adr, text));

    // ACT
    const outcome = runScript('gen:embedded:check', { cwd });

    // ASSERT
    expect(listed.status).toBe(0);
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(path);
    expect(outcome.stderr).toContain(adr);
  });
});
