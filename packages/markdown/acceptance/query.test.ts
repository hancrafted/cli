import { describe, expect, it } from 'vitest';
import { MARKDOWN_CONFIG_FILE } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { NOTES_CONFIG, TYPED_INTENT, UNTYPED } from './support/corpora.ts';
import { filesUnder, markdown, repositoryWith, USAGE } from './support/markdown.ts';

const FIELD_INTENT = 'The type decides where a reader looks';
const STEERED_CONFIG = `frontmatter:
  rules:
    - ruleId: notes
      folders: [docs/]
      intent: ${TYPED_INTENT}
      fields:
        type: { presence: required, intent: ${FIELD_INTENT} }
        title: { presence: required, maxLength: 40 }
`;

const notesRepository = (): string => repositoryWith({ [MARKDOWN_CONFIG_FILE]: STEERED_CONFIG, 'README.md': UNTYPED });

describe('success cases', () => {
  it('says what a path needs before the file exists, and creates nothing', () => {
    // ARRANGE
    const root = notesRepository();
    const filesBefore = filesUnder(root);
    const rule = { ruleId: 'notes', intent: TYPED_INTENT };

    // ACT
    const outcome = markdown(root, ['query', 'docs/new.md']);
    const { result } = JSON.parse(outcome.stdout);

    // ASSERT
    expect(outcome).toMatchObject({ status: 0, stderr: '' });
    expect(result).toMatchObject({
      governance: 'governed',
      path: 'docs/new.md',
      modules: [{ module: 'frontmatter', rule }],
    });
    expect(JSON.stringify(result.modules)).toContain('"maxLength":40');
    expect(filesUnder(root)).toEqual(filesBefore);
  });

  it('answers a batch in the order of the paths and keeps a path that comes twice', () => {
    // ARRANGE
    const root = notesRepository();
    const paths = ['README.md', 'docs/new.md', 'docs/new.md'];
    const readme = { governance: 'invisible', path: 'README.md' };
    const note = { governance: 'governed', path: 'docs/new.md' };

    // ACT
    const outcome = markdown(root, ['query', '--batch', ...paths]);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout)).toMatchObject({
      command: 'query',
      batch: true,
      paths,
      result: { results: [readme, note, note] },
    });
  });

  it('keeps only what carries an intent with --intents', () => {
    // ARRANGE
    const root = notesRepository();

    // ACT
    const outcome = markdown(root, ['query', '--intents', 'docs/new.md']);

    // ASSERT
    expect(JSON.parse(outcome.stdout)).toMatchObject({ command: 'query', intents: true });
    expect(outcome.stdout).toContain(TYPED_INTENT);
    expect(outcome.stdout).toContain(FIELD_INTENT);
    expect(outcome.stdout).not.toContain('title');
  });
});

describe('failure cases', () => {
  it.each([
    ['a batch without a path', ['query', '--batch']],
    ['two paths without --batch', ['query', 'docs/a.md', 'docs/b.md']],
    ['a query without a path', ['query']],
    ['a root, because a query reads no corpus', ['query', 'docs/a.md', '--root', 'docs']],
    ['--batch on another command', ['check', '--batch']],
    ['--intents on another command', ['audit', '--intents']],
  ])('refuses %s as a usage error', (_label, args) => {
    // ARRANGE
    const root = notesRepository();

    // ACT
    const outcome = markdown(root, args);

    // ASSERT
    expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringMatching(USAGE) });
  });

  it('answers a whole batch with one rejection when the config is missing', () => {
    // ARRANGE
    const root = repositoryWith({});
    const paths = ['docs/a.md', 'docs/b.md'];

    // ACT
    const outcome = markdown(root, ['query', '--batch', ...paths]);

    // ASSERT
    expect(outcome).toMatchObject({ status: 2, stderr: '' });
    expect(JSON.parse(outcome.stdout)).toMatchObject({ batch: true, paths, result: { error: 'CONFIG_REJECTED' } });
  });
});

describe('edge cases', () => {
  it('answers a path that no rule names as invisible, not as an error', () => {
    // ARRANGE
    const root = notesRepository();

    // ACT
    const outcome = markdown(root, ['query', 'README.md']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout).result).toEqual({ governance: 'invisible', path: 'README.md' });
  });

  it('lets the first matching rule decide alone', () => {
    // ARRANGE
    const later = NOTES_CONFIG.replace('frontmatter:\n  rules:\n', '').replace('ruleId: notes', 'ruleId: later');
    const root = repositoryWith({ [MARKDOWN_CONFIG_FILE]: `${STEERED_CONFIG}${later}` });

    // ACT
    const outcome = markdown(root, ['query', 'docs/new.md']);
    const { modules } = JSON.parse(outcome.stdout).result as { modules: { rule: { ruleId: string } }[] };

    // ASSERT
    expect(modules.map(({ rule }) => rule.ruleId)).toEqual(['notes']);
  });
});
