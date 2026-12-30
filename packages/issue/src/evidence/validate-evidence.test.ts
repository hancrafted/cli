import { describe, expect, it } from 'vitest';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import { citedPaths } from './cited-paths.pure.ts';
import { evidenceMessage } from './evidence-message.pure.ts';
import { validateEvidence } from './validate-evidence.pure.ts';

const FILES = new Map([['docs/links.md', 'A dead link   fails the check.\nNever fetch a link.']]);

const good = () => ({
  check: { script: 'exit 20', covers: 'the dead link' },
  gone: { quote: 'markdown check', script: 'exit 20' },
  wanted: { quote: 'A dead link fails the check.', source: 'docs/links.md' },
  contradiction: { path: 'docs/links.md', quote: 'Never fetch a link.', reason: 'it would fetch' },
  revert: { easy: true, reason: 'one commit' },
});

const problemsOf = (evidence: unknown): readonly string[] => {
  const result = validateEvidence(evidence, waitingTicket(), FILES);
  return result.kind === 'refused' ? result.problems : [];
};

describe('success cases', () => {
  it('accepts evidence whose quotes stand in the ticket and in the files that it names', () => {
    // ARRANGE
    const evidence = good();
    // ACT
    const actual = validateEvidence(evidence, waitingTicket(), FILES);
    // ASSERT
    expect(actual).toEqual({ kind: 'accepted', evidence });
  });

  it('accepts no check with its reason, a wanted line of the ticket and nothing else optional', () => {
    // ARRANGE
    const evidence = {
      check: { none: 'no command shows it' },
      wanted: { quote: 'accepts a broken link', source: 'ticket' },
      revert: { easy: false, reason: 'it changes stored data' },
    };
    // ACT
    const problems = problemsOf(evidence);
    // ASSERT
    expect(problems).toEqual([]);
  });

  it('puts the skill, the documents that hold decisions and then the ticket into the message', () => {
    // ARRANGE
    const { fields } = configDocument() as unknown as TriageConfig;
    const parts = { skill: '---\nname: a\n---\n# Triage', evidenceSkill: '---\nname: b\n---\n# Evidence' };
    // ACT
    const message = evidenceMessage({ ...parts, fields, decisions: ['docs/**'], ticket: waitingTicket() });
    // ASSERT
    expect(message).toMatch(/^# Triage\n# Evidence\n## Documents[^\n]*\n\n[^\n]+\n\["docs\/\*\*"\]\n## Fields\n/);
    expect(message).not.toContain('name: b');
  });
});

describe('failure cases', () => {
  const long = 'true\n'.repeat(201);

  it.each([
    [{ ...good(), state: 'done' }, 'answer.evidence: unknown key "state"'],
    [
      { ...good(), check: { script: 'exit 10', covers: 'x', result: 'solved' } },
      'answer.evidence.check: unknown key "result"',
    ],
    [
      { ...good(), check: { script: 'exit 10', covers: 'x', none: 'y' } },
      'answer.evidence.check: unknown key "script"',
    ],
    [{ ...good(), check: undefined }, 'answer.evidence.check: must be an object'],
    [
      { ...good(), check: { script: long, covers: 'x' } },
      'answer.evidence.check.script: has 201 lines, and a script takes at most 200',
    ],
    [
      { ...good(), gone: { quote: 'it crashes', script: 'exit 10' } },
      'answer.evidence.gone.quote: is not in the title, the body or a comment of the ticket',
    ],
    [
      { ...good(), wanted: { quote: 'A dead link passes.', source: 'docs/links.md' } },
      'answer.evidence.wanted.quote: is not in the file docs/links.md',
    ],
    [
      { ...good(), wanted: { quote: 'A dead link fails', source: 'docs/none.md' } },
      'answer.evidence.wanted.source: the commit holds no file "docs/none.md"',
    ],
    [
      { ...good(), wanted: { quote: 'A dead link fails', source: '../secret' } },
      'answer.evidence.wanted.source: must name a file inside the repository, not "../secret"',
    ],
    [
      { ...good(), contradiction: { path: '/etc/passwd', quote: 'root:x:0:0', reason: 'r' } },
      'answer.evidence.contradiction.path: must name a file inside the repository, not "/etc/passwd"',
    ],
    [{ ...good(), revert: { easy: 'yes', reason: 'r' } }, 'answer.evidence.revert.easy: must be true or false'],
    [undefined, 'answer.evidence: missing'],
  ])('refuses %j', (evidence, expected) => {
    // ARRANGE
    const broken = evidence;
    // ACT
    const problems = problemsOf(broken);
    // ASSERT
    expect(problems).toContain(expected);
  });
});

describe('edge cases', () => {
  it('cites only paths inside the repository, each once, and never the ticket', () => {
    // ARRANGE
    const evidence = {
      wanted: { source: 'ticket' },
      contradiction: { path: 'a/../../b' },
    };
    // ACT
    const actual = [citedPaths(good()), citedPaths(evidence), citedPaths({ wanted: { source: '.git/config' } })];
    // ASSERT
    expect(actual).toEqual([['docs/links.md'], [], []]);
  });

  it('accepts a script of 200 lines that ends with a line break', () => {
    // ARRANGE
    const evidence = { ...good(), check: { script: 'true\n'.repeat(200), covers: 'x' } };
    // ACT
    const problems = problemsOf(evidence);
    // ASSERT
    expect(problems).toEqual([]);
  });
});
