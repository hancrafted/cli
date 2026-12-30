import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MARKDOWN_CONFIG_FILE } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  LONG_PAST,
  RUNBOOK_INTENT,
  runbookRepository,
  RUNBOOKS,
  RUNBOOKS_CONFIG,
  STALE_INSTRUCTION,
} from './support/corpora.ts';
import { markdown, repositoryWith } from './support/markdown.ts';

const SILENT = { status: 0, stdout: '', stderr: '' };

const afterReading = (cwd: string, file: string) =>
  markdown(
    cwd,
    ['assess', '--hook'],
    JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: file } }),
  );

describe('success cases', () => {
  it.each([
    ['from the root', '.'],
    ['from a folder below it', 'docs'],
  ])('hands the agent the sentence, the date and the rule of a stale file, %s', (_label, folder) => {
    // ARRANGE
    const root = runbookRepository();
    const event = 'PostToolUse';

    // ACT
    const outcome = afterReading(join(root, folder), join(root, 'docs/stale.md'));
    const { hookEventName, additionalContext } = JSON.parse(outcome.stdout).hookSpecificOutput;

    // ASSERT
    expect(outcome).toMatchObject({ status: 0, stderr: '' });
    expect(hookEventName).toBe(event);
    for (const fact of ['docs/stale.md', STALE_INSTRUCTION, LONG_PAST, RUNBOOK_INTENT]) {
      expect(additionalContext).toContain(fact);
    }
  });
});

describe('failure cases', () => {
  it.each([
    ['no config', { 'docs/stale.md': RUNBOOKS['docs/stale.md'] }],
    ['a broken config', { ...RUNBOOKS, [MARKDOWN_CONFIG_FILE]: 'frontmatter: [' }],
  ])('stays silent and lets the agent go on with %s', (_label, files) => {
    // ARRANGE
    const root = repositoryWith(files);

    // ACT
    const outcome = afterReading(root, join(root, 'docs/stale.md'));

    // ASSERT
    expect(outcome).toEqual(SILENT);
  });

  it('stays silent on input that is not JSON', () => {
    // ARRANGE
    const root = runbookRepository();

    // ACT
    const outcome = markdown(root, ['assess', '--hook'], 'not a payload');

    // ASSERT
    expect(outcome).toEqual(SILENT);
  });
});

describe('edge cases', () => {
  it('follows the config that is nearest to the file', () => {
    // ARRANGE
    const nearestSentence = 'Ask the team of the inner folder.';
    const root = repositoryWith({
      ...RUNBOOKS,
      [`inner/${MARKDOWN_CONFIG_FILE}`]: RUNBOOKS_CONFIG.replace(STALE_INSTRUCTION, nearestSentence),
      'inner/docs/stale.md': RUNBOOKS['docs/stale.md'],
    });

    // ACT
    const outcome = afterReading(root, join(root, 'inner/docs/stale.md'));

    // ASSERT
    expect(outcome.stdout).toContain(nearestSentence);
  });

  it.each(['docs/fresh.md', 'docs/undated.md', 'loose.md'])('stays silent on %s, which is not stale', (file) => {
    // ARRANGE
    const root = runbookRepository();

    // ACT
    const outcome = afterReading(root, join(root, file));

    // ASSERT
    expect(outcome).toEqual(SILENT);
  });
});
