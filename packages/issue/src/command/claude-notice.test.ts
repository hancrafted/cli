import { describe, expect, it } from 'vitest';
import { claudeNotice } from './claude-notice.pure.ts';

const ONLY_THE_MAINTAINER = 'only when the Maintainer asks for it';

const fileWith = (text: string) => ({ kind: 'text', text }) as const;

describe('success cases', () => {
  it.each([
    ['the user', 'Run live evals on GitHub Copilot, and on Claude only when the user asks for it.'],
    ['the Maintainer', 'Run live evals on GitHub Copilot, and on Claude only when the Maintainer asks for it.'],
    ['the Maintainer over two lines', 'Run them on Claude only\nwhen the Maintainer asks for it.'],
  ])('names the rule of a project whose AGENTS.md leaves a run on Claude to %s', (_name, text) => {
    // ARRANGE
    const agentsFile = fileWith(text);
    // ACT
    const actual = claudeNotice(agentsFile);
    // ASSERT
    expect(actual).toContain(ONLY_THE_MAINTAINER);
  });
});

describe('failure cases', () => {
  it('claims no rule for a project without an AGENTS.md', () => {
    // ARRANGE
    const agentsFile = { kind: 'missing' } as const;
    // ACT
    const actual = claudeNotice(agentsFile);
    // ASSERT
    expect(actual).not.toContain('AGENTS.md');
  });
});

describe('edge cases', () => {
  it('claims no rule for a project whose AGENTS.md has none', () => {
    // ARRANGE
    const agentsFile = fileWith('Run live evals on Claude.');
    // ACT
    const actual = claudeNotice(agentsFile);
    // ASSERT
    expect(actual).not.toContain('AGENTS.md');
  });
});
