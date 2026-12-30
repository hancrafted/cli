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
import { filesUnder, markdown, repositoryWith, USAGE } from './support/markdown.ts';

const BEFORE_THE_DATE = '1999-12-31T00:00:00Z';
const AFTER_THE_DATE = '2000-01-02T00:00:00Z';
const MODULE_SENTENCE = 'Ask the owner of the document.';
const RULE_WITHOUT_SENTENCE = RUNBOOKS_CONFIG.replace(`      assess:\n        stale: ${STALE_INSTRUCTION}\n`, '');

describe('success cases', () => {
  it('answers REVIEW with the sentence of the rule after the freshness date', () => {
    // ARRANGE
    const root = runbookRepository();
    const review = {
      module: 'frontmatter',
      agentAction: 'REVIEW',
      state: 'stale',
      instruction: STALE_INSTRUCTION,
      evidence: { field: 'stale_after', value: LONG_PAST },
      rule: { ruleId: 'runbooks', intent: RUNBOOK_INTENT },
    };

    // ACT
    const outcome = markdown(root, ['assess', 'docs/stale.md', '--now', AFTER_THE_DATE]);
    const answer = JSON.parse(outcome.stdout);

    // ASSERT
    expect(outcome).toMatchObject({ status: 0, stderr: '' });
    expect(answer).toMatchObject({ command: 'assess', path: 'docs/stale.md', now: AFTER_THE_DATE });
    expect(answer.result.modules).toEqual([expect.objectContaining(review)]);
  });

  it.each([
    [
      'the sentence of the whole Module when the rule has none',
      RULE_WITHOUT_SENTENCE,
      { instruction: MODULE_SENTENCE, source: 'module-wide' },
    ],
    [
      'the sentence of the rule when both have one',
      RUNBOOKS_CONFIG,
      { instruction: STALE_INSTRUCTION, source: 'rule' },
    ],
  ])('hands over %s', (_label, rules, prompt) => {
    // ARRANGE
    const moduleWide = `frontmatter:\n  assess:\n    stale: ${MODULE_SENTENCE}\n`;
    const root = repositoryWith({ ...RUNBOOKS, [MARKDOWN_CONFIG_FILE]: rules.replace('frontmatter:\n', moduleWide) });

    // ACT
    const outcome = markdown(root, ['assess', 'docs/stale.md', '--now', AFTER_THE_DATE]);

    // ASSERT
    expect(JSON.parse(outcome.stdout).result.modules).toEqual([expect.objectContaining(prompt)]);
  });

  it('reads the config that --config names', () => {
    // ARRANGE
    const root = repositoryWith({ 'rules.yaml': RUNBOOKS_CONFIG, 'docs/stale.md': RUNBOOKS['docs/stale.md'] });

    // ACT
    const outcome = markdown(root, ['assess', 'docs/stale.md', '--config', 'rules.yaml', '--now', AFTER_THE_DATE]);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout)).toMatchObject({
      config: 'rules.yaml',
      result: { modules: [{ agentAction: 'REVIEW', instruction: STALE_INSTRUCTION }] },
    });
  });

  it('answers PROCEED for the same file before that date', () => {
    // ARRANGE
    const root = runbookRepository();

    // ACT
    const outcome = markdown(root, ['assess', 'docs/stale.md', '--now', BEFORE_THE_DATE]);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout).result.modules).toEqual([
      expect.objectContaining({ agentAction: 'PROCEED', state: 'fresh' }),
    ]);
  });
});

describe('failure cases', () => {
  it('answers FIX_FILE for a governed file without a date, and still exits with 0', () => {
    // ARRANGE
    const root = runbookRepository();

    // ACT
    const outcome = markdown(root, ['assess', 'docs/undated.md', '--now', AFTER_THE_DATE]);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout).result.modules).toEqual([expect.objectContaining({ agentAction: 'FIX_FILE' })]);
  });

  it.each([
    ['an instant without an offset', ['assess', 'docs/stale.md', '--now', '2026-12-01T00:00:00']],
    ['no path', ['assess']],
    ['a root', ['assess', 'docs/stale.md', '--root', 'docs']],
  ])('refuses %s as a usage error', (_label, args) => {
    // ARRANGE
    const root = runbookRepository();

    // ACT
    const outcome = markdown(root, args);

    // ASSERT
    expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringMatching(USAGE) });
  });
});

describe('edge cases', () => {
  it('answers PROCEED for a file that no rule names', () => {
    // ARRANGE
    const root = runbookRepository();

    // ACT
    const outcome = markdown(root, ['assess', 'loose.md', '--now', AFTER_THE_DATE]);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(JSON.parse(outcome.stdout).result).toMatchObject({ state: 'ungoverned', agentAction: 'PROCEED' });
  });

  it('gives the same answer again for the instant that it echoed, and writes nothing', () => {
    // ARRANGE
    const root = runbookRepository();
    const filesBefore = filesUnder(root);

    // ACT
    const unpinned = markdown(root, ['assess', 'docs/stale.md']);
    const echoed = JSON.parse(unpinned.stdout).now as string;
    const replayed = markdown(root, ['assess', 'docs/stale.md', '--now', echoed]);

    // ASSERT
    expect(unpinned.stdout).toContain('"REVIEW"');
    expect(replayed).toEqual(unpinned);
    expect(filesUnder(root)).toEqual(filesBefore);
  });
});
