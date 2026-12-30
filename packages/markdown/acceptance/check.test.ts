import { join } from 'node:path';
import { chmodSync, symlinkSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MARKDOWN_CONFIG_FILE } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { INDEXED_CONFIG, NOTES_CONFIG, runbookRepository, TYPED, TYPED_INTENT, UNTYPED } from './support/corpora.ts';
import { filesUnder, markdown, repositoryWith, USAGE } from './support/markdown.ts';

const NESTED_CORPUS = {
  'configs/rules.yaml': NOTES_CONFIG,
  'corpus/docs/good.md': TYPED,
  'corpus/docs/bad.md': UNTYPED,
};
const NESTED_OPTIONS = ['--root', 'corpus', '--config', 'configs/rules.yaml'];

describe('success cases', () => {
  it('exits with 0 and counts the governed files, also without a command', () => {
    // ARRANGE
    const root = repositoryWith({
      [MARKDOWN_CONFIG_FILE]: NOTES_CONFIG,
      'docs/a.md': TYPED,
      'docs/b.md': TYPED,
      'README.md': UNTYPED,
    });
    const answer = {
      command: 'check',
      result: { summary: { governedFiles: 2, invalidFiles: 0, totalViolations: 0 }, files: [] },
    };

    // ACT
    const named = markdown(root, ['check']);
    const bare = markdown(root, []);

    // ASSERT
    expect(named).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(named.stdout)).toMatchObject(answer);
    expect(bare).toEqual(named);
  });

  it('resolves --root, --config and a path from the current folder', () => {
    // ARRANGE
    const root = repositoryWith(NESTED_CORPUS);
    const answer = { root: 'corpus', config: 'configs/rules.yaml', paths: ['corpus/docs/good.md'] };
    const summary = { governedFiles: 1, invalidFiles: 0, totalViolations: 0 };

    // ACT
    const outcome = markdown(root, ['check', 'corpus/docs/good.md', ...NESTED_OPTIONS]);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout)).toMatchObject({ ...answer, result: { summary } });
  });
});

describe('failure cases', () => {
  it('exits with 1 and names the file, the field and the intent of the rule', () => {
    // ARRANGE
    const root = repositoryWith(NESTED_CORPUS);
    const violated = { path: 'docs/bad.md' };

    // ACT
    const outcome = markdown(root, ['check', ...NESTED_OPTIONS]);
    const { result } = JSON.parse(outcome.stdout);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(result.summary).toMatchObject({ governedFiles: 2, invalidFiles: 1, totalViolations: 1 });
    expect(result.files).toEqual([expect.objectContaining(violated)]);
    expect(JSON.stringify(result.files)).toContain('"field":"type"');
    expect(JSON.stringify(result.files)).toContain(TYPED_INTENT);
  });

  it.each([
    ['a path that does not exist', ['check', 'docs/gone.md'], 'docs/gone.md'],
    ['a path outside the root', ['check', 'README.md', '--root', 'docs'], 'README.md'],
    ['an instant, because a check reads no clock', ['check', '--now', '2026-12-01T00:00:00Z'], ''],
  ])('refuses %s as a usage error', (_label, args, named) => {
    // ARRANGE
    const root = repositoryWith({
      [MARKDOWN_CONFIG_FILE]: NOTES_CONFIG,
      'README.md': UNTYPED,
      'docs/good.md': TYPED,
    });

    // ACT
    const outcome = markdown(root, args);

    // ASSERT
    expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringMatching(USAGE) });
    expect(outcome.stderr).toContain(named);
  });

  it('does not judge a governed file that is a link to a place outside the root', () => {
    // ARRANGE
    const outside = repositoryWith({ 'private.md': TYPED });
    const root = repositoryWith({ [MARKDOWN_CONFIG_FILE]: NOTES_CONFIG, 'docs/good.md': TYPED });
    symlinkSync(join(outside, 'private.md'), join(root, 'docs/linked.md'));

    // ACT
    const outcome = markdown(root, ['check']);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stdout).toBe('');
  });

  it('does not pass over a governed file that it cannot read, and names it', () => {
    // ARRANGE
    const root = repositoryWith({
      [MARKDOWN_CONFIG_FILE]: NOTES_CONFIG,
      'docs/good.md': TYPED,
      'docs/locked.md': UNTYPED,
    });
    chmodSync(join(root, 'docs/locked.md'), 0o000);

    // ACT
    const outcome = markdown(root, ['check']);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stdout).toBe('');
    expect(outcome.stderr).toContain('docs/locked.md');
  });
});

describe('edge cases', () => {
  it('passes a document past its freshness date, because a check reads no clock', () => {
    // ARRANGE
    const root = runbookRepository();

    // ACT
    const outcome = markdown(root, ['check', 'docs/stale.md']);

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('does not count the documents of installed packages', () => {
    // ARRANGE
    const everywhere = NOTES_CONFIG.replace('[docs/]', '[docs/, node_modules/pkg/]');
    const root = repositoryWith({
      [MARKDOWN_CONFIG_FILE]: everywhere,
      'docs/good.md': TYPED,
      'node_modules/pkg/bad.md': UNTYPED,
    });
    const summary = { governedFiles: 1, invalidFiles: 0 };

    // ACT
    const outcome = markdown(root, ['check']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout).result.summary).toMatchObject(summary);
  });

  it('reports a missing and a stale index without writing any file', () => {
    // ARRANGE
    const root = repositoryWith({
      [MARKDOWN_CONFIG_FILE]: INDEXED_CONFIG,
      'docs/a.md': UNTYPED,
      'docs/index.md': '<!-- indexes:start -->\n<!-- indexes:end -->\n',
      'docs/sub/b.md': UNTYPED,
    });
    const filesBefore = filesUnder(root);
    const indexes = [
      { folder: 'docs/', state: 'stale' },
      { folder: 'docs/sub/', state: 'missing' },
    ];

    // ACT
    const outcome = markdown(root, ['check']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(JSON.parse(outcome.stdout).result.indexes).toEqual(indexes);
    expect(outcome.stderr).toContain('hancrafted markdown index');
    expect(filesUnder(root)).toEqual(filesBefore);
  });
});
