/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HDOC-001-document-folders.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const first = ruleSet.rules['doc-folder-first-document'];
const configured = ruleSet.rules['doc-folder-configured'];
const CONFIG = 'hancrafted.config.yaml';
const filesOf = (violations: Reported[]): string[] => violations.map((violation) => violation.file ?? '');

const DOCUMENT_FOLDERS = ['docs/', 'packages/*/docs/'];
const PROJECT = { [CONFIG]: JSON.stringify({ project: { documentFolders: DOCUMENT_FOLDERS } }) };

const configOf = (
  folders: string[],
  directories: string[],
  documentFolders: string[] = DOCUMENT_FOLDERS,
): Record<string, string> => ({
  [CONFIG]: JSON.stringify({ project: { documentFolders }, markdown: {
    frontmatter: {
      rules: [
        { ruleId: 'index', folders: directories, fileNames: ['index.md'] },
        { ruleId: 'documents', folders },
      ],
    },
    indexes: { folders: Object.fromEntries(directories.map((directory) => [directory, null])) },
  } }),
});

const documents = (...paths: string[]): Record<string, string> => ({
  ...PROJECT,
  ...Object.fromEntries(paths.map((path) => [path, '#'])),
});

describe('success cases', () => {
  it('passes a domain and a root folder whose folders the config names on the whole way down', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...documents('packages/shop/docs/product/index.md', 'packages/shop/docs/product/cart.md', 'docs/reports/load.md'),
      ...configOf(
        ['packages/shop/docs/product/', 'docs/reports/'],
        ['packages/shop/docs/', 'packages/shop/docs/product/', 'docs/', 'docs/reports/'],
      ),
    });
    // ACT
    await first.check(ctx);
    await configured.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes a repository without such documents and without a markdown config', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(documents('docs/guide.md', 'docs/agents/tracker.md', 'README.md'));
    // ACT
    await first.check(ctx);
    await configured.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a kind folder that holds only its index', async () => {
    // ARRANGE
    const index = 'packages/shop/docs/decision-records/index.md';
    const { ctx, violations } = fakeRuleContext(documents(index));
    // ACT
    await first.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual([index]);
    expect(violations[0]?.message).toContain('(HDOC-001 [doc-folder-first-document])');
  });

  it('fails a document in the root docs/ when the config names only a rule for its kind and no index', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...documents('docs/product/cart.md'),
      ...configOf(['docs/product/'], []),
    });
    // ACT
    await configured.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(['docs/product/cart.md']);
    expect(violations[0]?.message).toContain('(HDOC-001 [doc-folder-configured])');
  });

  it.each([
    { from: 'the rules', folders: [], indexes: ['docs/', 'docs/product/'], missing: 'docs/product/ in the folders:' },
    { from: 'the indexes', folders: ['docs/product/'], indexes: ['docs/'], missing: 'docs/product/ under indexes:' },
    {
      from: 'the index above',
      folders: ['docs/product/'],
      indexes: ['docs/product/'],
      missing: 'docs/ under indexes:',
    },
  ])('fails a document whose folder the config leaves out of $from, and says where', async (row) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...documents('docs/product/cart.md'),
      ...configOf(row.folders, row.indexes),
    });
    // ACT
    await configured.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain(`does not name ${row.missing}`);
  });
});

describe('edge cases', () => {
  it('fails each docs folder that the config names and project.documentFolders does not cover, and no other folder', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...configOf(['./', 'skills/', 'docs/agents/', 'guides/reports/'], ['packages/shop/docs/'], ['docs/']),
      'packages/shop/docs/product/cart.md': '#',
    });
    // ACT
    await configured.check(ctx);
    // ASSERT
    expect(violations.map(({ message }) => message.split(' ')[0])).toEqual(['packages/shop/docs/', 'guides/reports/']);
    expect(filesOf(violations)).toEqual([CONFIG, CONFIG]);
  });

  it.each([
    { from: 'a config that lists other docs folders', config: '{ "project": { "documentFolders": ["guides/"] } }', found: 'guides/' },
    { from: 'a config without the list', config: '{}', found: 'docs/' },
  ])('reads the docs folders of $from and no others', async ({ config, found }) => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      [CONFIG]: config,
      'docs/product/index.md': '#',
      'guides/product/index.md': '#',
      'packages/shop/docs/product/index.md': '#',
    });
    // ACT
    await first.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual([`${found}product/index.md`]);
  });

  it('refuses a list of docs folders without trailing slashes', async () => {
    // ARRANGE
    const { ctx } = fakeRuleContext({ [CONFIG]: '{ "project": { "documentFolders": ["docs"] } }' });
    // ACT
    const actual = first.check(ctx);
    // ASSERT
    await expect(actual).rejects.toThrow('"project.documentFolders" must be a list of folders');
  });

  it('passes a domain that the config does not name at all beside one that it names', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...documents('packages/shop/docs/product/cart.md', 'packages/legacy/docs/decision-records/0001-tool.md'),
      ...configOf(['packages/shop/docs/product/'], ['packages/shop/docs/', 'packages/shop/docs/product/']),
    });
    // ACT
    await configured.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('fails a folder above whose index.md no rule covers', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...documents('docs/product/cart.md'),
      [CONFIG]: JSON.stringify({ markdown: {
        frontmatter: { rules: [{ ruleId: 'product', folders: ['docs/product/'] }] },
        indexes: { folders: { 'docs/': null, 'docs/product/': null } },
      } }),
    });
    // ACT
    await configured.check(ctx);
    // ASSERT
    expect(violations[0]?.message).toContain('does not name docs/ in a frontmatter: rule for index.md (');
  });

  it('fails a subfolder of a kind folder that the config does not name', async () => {
    // ARRANGE
    const nested = 'docs/product/checkout/pay.md';
    const { ctx, violations } = fakeRuleContext({
      ...documents('docs/product/cart.md', nested),
      ...configOf(['docs/product/'], ['docs/', 'docs/product/']),
    });
    // ACT
    await configured.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual([nested]);
  });

  it('accepts a kind folder whose only document is in a subfolder', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(documents('docs/product/index.md', 'docs/product/checkout/pay.md'));
    // ACT
    await first.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('does not count a rule that is limited to file names, such as the rule for index.md', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...documents('docs/product/cart.md'),
      [CONFIG]: JSON.stringify({ markdown: {
        frontmatter: { rules: [{ ruleId: 'index', folders: ['docs/', 'docs/product/'], fileNames: ['index.md'] }] },
        indexes: { folders: { 'docs/': null, 'docs/product/': null } },
      } }),
    });
    // ACT
    await configured.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(['docs/product/cart.md']);
  });
});
