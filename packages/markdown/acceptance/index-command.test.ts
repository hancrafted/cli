import { mkdirSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MARKDOWN_CONFIG_FILE } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { INDEXED_CONFIG, NOTES_CONFIG, TYPED } from './support/corpora.ts';
import { filesUnder, markdown, repositoryWith, USAGE } from './support/markdown.ts';

const EMPTY_LIST = '<!-- indexes:start -->\n<!-- indexes:end -->\n';
const TITLED = '---\ntitle: Setup\ndescription: How to begin.\n---\n';

const DOCUMENTS = { 'docs/setup.md': TITLED, 'docs/sub/plain.md': 'plain\n' };

describe('success cases', () => {
  it('writes the list between the markers and keeps the text around them', () => {
    // ARRANGE
    const root = repositoryWith({
      [MARKDOWN_CONFIG_FILE]: INDEXED_CONFIG,
      ...DOCUMENTS,
      'docs/index.md': `# Docs\n\n${EMPTY_LIST}\nAfter\n`,
    });
    const list = '- [Setup](setup.md) - How to begin.\n- [sub](sub/index.md)';
    const parent = `# Docs\n\n<!-- indexes:start -->\n\n${list}\n\n<!-- indexes:end -->\n\nAfter\n`;
    const child = '<!-- indexes:start -->\n\n- [plain](plain.md)\n\n<!-- indexes:end -->\n';
    const result = { written: ['docs/index.md', 'docs/sub/index.md'], unchanged: [], refused: [] };

    // ACT
    const outcome = markdown(root, ['index']);

    // ASSERT
    expect(outcome).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(outcome.stdout)).toMatchObject({ command: 'index', result });
    expect(readFileSync(join(root, 'docs/index.md'), 'utf8')).toBe(parent);
    expect(readFileSync(join(root, 'docs/sub/index.md'), 'utf8')).toBe(child);
  });

  it('writes below --root with the config of --config, and a check then passes', () => {
    // ARRANGE
    const root = repositoryWith({ 'rules.yaml': INDEXED_CONFIG, 'corpus/docs/sub/a.md': 'a\n' });
    const options = ['--root', 'corpus', '--config', 'rules.yaml'];

    // ACT
    const index = markdown(root, ['index', ...options]);
    const check = markdown(root, ['check', ...options]);

    // ASSERT
    expect([index.status, check.status]).toEqual([0, 0]);
    expect(Object.keys(filesUnder(root))).toEqual(
      expect.arrayContaining(['corpus/docs/index.md', 'corpus/docs/sub/index.md']),
    );
  });
});

describe('failure cases', () => {
  it('writes no file at all when one index has no markers', () => {
    // ARRANGE
    const root = repositoryWith({
      [MARKDOWN_CONFIG_FILE]: INDEXED_CONFIG,
      ...DOCUMENTS,
      'docs/index.md': '# By hand\n',
    });
    const filesBefore = filesUnder(root);
    const refused = [{ path: 'docs/index.md', refusal: 'INDEXES__MARKERS_MISSING' }];

    // ACT
    const outcome = markdown(root, ['index']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(JSON.parse(outcome.stdout).result).toMatchObject({ written: [], refused });
    expect(outcome.stderr).toContain('docs/index.md');
    expect(filesUnder(root)).toEqual(filesBefore);
  });

  it('never writes through a link that leaves the root', () => {
    // ARRANGE
    const outside = repositoryWith({ 'kept.md': EMPTY_LIST });
    const root = repositoryWith({ [MARKDOWN_CONFIG_FILE]: INDEXED_CONFIG });
    mkdirSync(join(root, 'docs/sub'), { recursive: true });
    symlinkSync(join(outside, 'kept.md'), join(root, 'docs/index.md'));
    const refused = [{ path: 'docs/index.md', refusal: 'INDEXES__SYMLINK' }];

    // ACT
    const outcome = markdown(root, ['index']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(JSON.parse(outcome.stdout).result.refused).toEqual(refused);
    expect(filesUnder(outside)).toEqual({ 'kept.md': EMPTY_LIST });
  });

  it.each([
    ['a path', ['index', 'docs/']],
    ['one Module', ['frontmatter', 'index']],
    ['--each', ['index', '--each', 'docs']],
  ])('refuses %s as a usage error and writes nothing', (_label, args) => {
    // ARRANGE
    const root = repositoryWith({ [MARKDOWN_CONFIG_FILE]: INDEXED_CONFIG, ...DOCUMENTS });
    const filesBefore = filesUnder(root);

    // ACT
    const outcome = markdown(root, args);

    // ASSERT
    expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringMatching(USAGE) });
    expect(filesUnder(root)).toEqual(filesBefore);
  });

  it('rejects a config that names no index', () => {
    // ARRANGE
    const root = repositoryWith({ [MARKDOWN_CONFIG_FILE]: NOTES_CONFIG, 'docs/a.md': TYPED });

    // ACT
    const outcome = markdown(root, ['index']);

    // ASSERT
    expect(outcome).toMatchObject({ status: 2, stderr: '' });
    expect(JSON.parse(outcome.stdout).result.error).toBe('CONFIG_REJECTED');
  });
});

describe('edge cases', () => {
  it('leaves current files untouched in a second run', () => {
    // ARRANGE
    const root = repositoryWith({ [MARKDOWN_CONFIG_FILE]: INDEXED_CONFIG, ...DOCUMENTS });
    const indexes = ['docs/index.md', 'docs/sub/index.md'];
    const changedAt = () => indexes.map((path) => statSync(join(root, path), { bigint: true }).mtimeNs);

    // ACT
    markdown(root, ['index']);
    const changedAtFirst = changedAt();
    const outcome = markdown(root, ['index']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout).result).toMatchObject({ written: [], unchanged: indexes, refused: [] });
    expect(changedAt()).toEqual(changedAtFirst);
  });
});
