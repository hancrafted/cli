import { describe, expect, it } from 'vitest';
import { MARKDOWN_CONFIG_FILE } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { INDEXED_CONFIG, NOTES_CONFIG, TYPED, UNTYPED } from './support/corpora.ts';
import { markdown, repositoryWith, USAGE } from './support/markdown.ts';

const governed = (folder: string, document: string) => ({
  [`${folder}/${MARKDOWN_CONFIG_FILE}`]: NOTES_CONFIG,
  [`${folder}/docs/note.md`]: document,
});

const GOOD_AND_BAD = { ...governed('parts/bad', UNTYPED), ...governed('parts/good', TYPED) };

function runsOf(stdout: string): { root: string; exit: number; response: unknown; governsNothing?: boolean }[] {
  return JSON.parse(stdout).runs;
}

describe('success cases', () => {
  it.each(['check', 'audit'])('runs %s in every subfolder with the config of that subfolder', (command) => {
    // ARRANGE
    const root = repositoryWith({ ...governed('parts/one', TYPED), ...governed('parts/two', TYPED) });
    const run = (folder: string) => ({
      root: folder,
      config: `${folder}/${MARKDOWN_CONFIG_FILE}`,
      exit: 0,
      response: expect.objectContaining({ command, root: folder }),
    });
    const answer = {
      command: 'each',
      each: 'parts',
      runs: [run('parts/one'), run('parts/two')],
      ungoverned: [],
    };

    // ACT
    const outcome = markdown(root, [command, '--each', 'parts']);

    // ASSERT
    expect(outcome).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(outcome.stdout)).toEqual(answer);
  });
});

describe('failure cases', () => {
  it('names the subfolder and the repair for an index that is missing in it', () => {
    // ARRANGE
    const root = repositoryWith({
      [`parts/one/${MARKDOWN_CONFIG_FILE}`]: INDEXED_CONFIG,
      'parts/one/docs/sub/a.md': UNTYPED,
    });

    // ACT
    const outcome = markdown(root, ['check', '--each', 'parts']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain('parts/one');
    expect(outcome.stderr).toContain('hancrafted markdown index');
  });

  it('exits with 1 for one bad subfolder and still reports the good one', () => {
    // ARRANGE
    const root = repositoryWith(GOOD_AND_BAD);
    const exits = [
      ['parts/bad', 1],
      ['parts/good', 0],
    ];

    // ACT
    const outcome = markdown(root, ['check', '--each', 'parts']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(runsOf(outcome.stdout).map(({ root: folder, exit }) => [folder, exit])).toEqual(exits);
  });

  it('exits with 2 when one config is rejected, also beside a violation', () => {
    // ARRANGE
    const root = repositoryWith({ ...GOOD_AND_BAD, [`parts/broken/${MARKDOWN_CONFIG_FILE}`]: 'no-such-module: {}\n' });
    const exits = [
      ['parts/bad', 1],
      ['parts/broken', 2],
      ['parts/good', 0],
    ];

    // ACT
    const outcome = markdown(root, ['check', '--each', 'parts']);

    // ASSERT
    expect(outcome.status).toBe(2);
    expect(runsOf(outcome.stdout).map(({ root: folder, exit }) => [folder, exit])).toEqual(exits);
  });

  it('fails a subfolder whose config governs no file, and names it', () => {
    // ARRANGE
    const root = repositoryWith({ [`parts/empty/${MARKDOWN_CONFIG_FILE}`]: NOTES_CONFIG, 'parts/empty/a.md': UNTYPED });

    // ACT
    const outcome = markdown(root, ['check', '--each', 'parts']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(runsOf(outcome.stdout)).toEqual([expect.objectContaining({ root: 'parts/empty', governsNothing: true })]);
    expect(outcome.stderr).toContain('parts/empty');
  });

  it.each([
    ['a folder that does not exist', ['check', '--each', 'gone']],
    ['a file', ['check', '--each', 'README.md']],
    ['--root beside it', ['check', '--each', 'parts', '--root', 'parts']],
    ['a path beside it', ['check', 'README.md', '--each', 'parts']],
    ['a command that is not check or audit', ['query', 'README.md', '--each', 'parts']],
  ])('refuses %s as a usage error', (_label, args) => {
    // ARRANGE
    const root = repositoryWith({ ...GOOD_AND_BAD, 'README.md': UNTYPED });

    // ACT
    const outcome = markdown(root, args);

    // ASSERT
    expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringMatching(USAGE) });
  });
});

describe('edge cases', () => {
  it('runs only the named Module in every subfolder', () => {
    // ARRANGE
    const bothModules = `${NOTES_CONFIG}body-structure:
  rules:
    - ruleId: flat
      folders: [docs/]
      intent: Notes stay flat
      maxLevel: 2
`;
    const root = repositoryWith({
      [`parts/one/${MARKDOWN_CONFIG_FILE}`]: bothModules,
      'parts/one/docs/untyped.md': UNTYPED,
    });
    const modules = ['body-structure'];

    // ACT
    const outcome = markdown(root, ['body-structure', 'check', '--each', 'parts']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(runsOf(outcome.stdout).map(({ response }) => response)).toEqual([expect.objectContaining({ modules })]);
  });

  it('answers a subfolder as a check of that subfolder alone does', () => {
    // ARRANGE
    const root = repositoryWith(governed('parts/bad', UNTYPED));
    const config = `parts/bad/${MARKDOWN_CONFIG_FILE}`;

    // ACT
    const alone = markdown(root, ['check', '--root', 'parts/bad', '--config', config]);
    const each = markdown(root, ['check', '--each', 'parts']);

    // ASSERT
    expect(runsOf(each.stdout)[0]?.response).toEqual(JSON.parse(alone.stdout));
  });

  it('lists a subfolder without a config, looks no deeper, and skips dot folders and files', () => {
    // ARRANGE
    const root = repositoryWith({
      ...governed('parts/good', TYPED),
      ...governed('parts/group/inner', UNTYPED),
      ...governed('parts/.hidden', UNTYPED),
      'parts/README.md': UNTYPED,
    });

    // ACT
    const outcome = markdown(root, ['check', '--each', 'parts']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(runsOf(outcome.stdout).map(({ root: folder }) => folder)).toEqual(['parts/good']);
    expect(JSON.parse(outcome.stdout).ungoverned).toEqual(['parts/group']);
  });
});
