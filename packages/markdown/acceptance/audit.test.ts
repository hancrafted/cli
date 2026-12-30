import { describe, expect, it } from 'vitest';
import { MARKDOWN_CONFIG_FILE } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { NOTES_CONFIG, UNTYPED } from './support/corpora.ts';
import { markdown, repositoryWith, USAGE } from './support/markdown.ts';

const THREE_RULES = `${NOTES_CONFIG}    - ruleId: shadowed
      folders: [docs/]
      intent: Comes second for the same folder
      fields:
        type: { presence: required }
    - ruleId: idle
      folders: [gone/]
      intent: Names a folder without documents
      fields:
        type: { presence: required }
`;

const auditedRepository = (): string =>
  repositoryWith({ [MARKDOWN_CONFIG_FILE]: THREE_RULES, 'docs/a.md': UNTYPED, 'docs/b.md': UNTYPED });

describe('success cases', () => {
  it('counts what each rule won and shows the rule that governs nothing', () => {
    // ARRANGE
    const root = auditedRepository();
    const fates = [
      { rule: { ruleId: 'notes' }, won: 2, shadowed: 0 },
      { rule: { ruleId: 'shadowed' }, won: 0, shadowed: 2 },
      { rule: { ruleId: 'idle' }, won: 0, shadowed: 0 },
    ];

    // ACT
    const outcome = markdown(root, ['audit']);
    const { command, result } = JSON.parse(outcome.stdout);

    // ASSERT
    expect(command).toBe('audit');
    expect(result.modules[0]).toMatchObject({ module: 'frontmatter', rules: fates });
  });
});

describe('failure cases', () => {
  it('refuses a root that does not exist instead of auditing nothing', () => {
    // ARRANGE
    const root = auditedRepository();

    // ACT
    const outcome = markdown(root, ['audit', '--root', 'gone']);

    // ASSERT
    expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringMatching(USAGE) });
  });
});

describe('edge cases', () => {
  it('exits with 0 on a corpus that a check fails', () => {
    // ARRANGE
    const root = auditedRepository();

    // ACT
    const check = markdown(root, ['check']);
    const audit = markdown(root, ['audit']);

    // ASSERT
    expect(check.status).toBe(1);
    expect(audit).toMatchObject({ status: 0, stderr: '' });
  });
});
