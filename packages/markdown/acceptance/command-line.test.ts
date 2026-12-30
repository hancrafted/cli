import { describe, expect, it } from 'vitest';
import { MARKDOWN_CONFIG_FILE } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { NOTES_CONFIG, UNTYPED } from './support/corpora.ts';
import { markdown, repositoryWith, USAGE } from './support/markdown.ts';

const invalidRepository = (): string => repositoryWith({ [MARKDOWN_CONFIG_FILE]: NOTES_CONFIG, 'docs/a.md': UNTYPED });

describe('success cases', () => {
  it('prints the help without a config, and names every command', () => {
    // ARRANGE
    const root = repositoryWith({});
    const commands = ['check', 'query', 'audit', 'assess', 'index'];

    // ACT
    const outcome = markdown(root, ['--help']);

    // ASSERT
    expect(outcome).toMatchObject({ status: 0, stderr: '' });
    for (const command of commands) expect(outcome.stdout).toContain(command);
  });

  it('runs one Module alone, and the exit code is about that Module only', () => {
    // ARRANGE
    const root = invalidRepository();

    // ACT
    const both = markdown(root, ['check']);
    const one = markdown(root, ['body-structure', 'check']);

    // ASSERT
    expect([both.status, one.status]).toEqual([1, 0]);
    expect(JSON.parse(both.stdout).modules).toEqual(['frontmatter', 'body-structure']);
    expect(JSON.parse(one.stdout).modules).toEqual(['body-structure']);
  });
});

describe('failure cases', () => {
  it.each([
    ['an unknown flag', ['check', '--no-such-flag'], ''],
    ['an unknown Module', ['frontmater', 'check'], 'frontmater'],
    ['a Module without a command', ['body-structure'], 'body-structure'],
    ['a command that the Module lacks', ['body-structure', 'assess', 'docs/a.md'], 'frontmatter'],
  ])('refuses %s on stderr only', (_label, args, named) => {
    // ARRANGE
    const root = invalidRepository();

    // ACT
    const outcome = markdown(root, args);

    // ASSERT
    expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringMatching(USAGE) });
    expect(outcome.stderr).toContain(named);
  });

  it.each([
    ['check', ['check']],
    ['query', ['query', 'docs/a.md']],
    ['audit', ['audit']],
    ['assess', ['assess', 'docs/a.md']],
    ['index', ['index']],
  ])('rejects a missing config on stdout only for %s', (command, args) => {
    // ARRANGE
    const root = repositoryWith({ 'docs/a.md': UNTYPED });
    const result = { error: 'CONFIG_REJECTED', faults: [{ code: 'CONFIG_NOT_FOUND' }] };

    // ACT
    const outcome = markdown(root, args);

    // ASSERT
    expect(outcome).toMatchObject({ status: 2, stderr: '' });
    expect(JSON.parse(outcome.stdout)).toMatchObject({ command, result });
  });
});

describe('edge cases', () => {
  it('names the unknown key of a config', () => {
    // ARRANGE
    const root = repositoryWith({ [MARKDOWN_CONFIG_FILE]: `${NOTES_CONFIG}frontmater: {}\n` });

    // ACT
    const outcome = markdown(root, ['check']);

    // ASSERT
    expect(outcome.status).toBe(2);
    expect(outcome.stdout).toContain('frontmater"');
  });
});
