import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type Outcome, REPOSITORY, temporaryFolder } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { runShell, smallProject } from '../../suites/acceptance/support/project.ts';

interface Hook {
  readonly matcher: string;
  readonly command: string;
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(join(REPOSITORY, path), 'utf8'));

const claude = readJson('.claude/settings.json') as {
  hooks: { SubagentStart: { matcher: string; hooks: { command: string }[] }[] };
};
const copilot = readJson('.github/hooks/subagent-context.json') as { hooks: { subagentStart: Hook[] } };
const CLAUDE_HOOKS: Hook[] = claude.hooks.SubagentStart.flatMap(({ matcher, hooks }) =>
  hooks.map(({ command }) => ({ matcher, command })),
);
const COPILOT_HOOKS = copilot.hooks.subagentStart;

const startsFor = (type: string, hooks: readonly Hook[]): string[] =>
  hooks.filter(({ matcher }) => new RegExp(`^(?:${matcher})$`).test(type)).map(({ command }) => command);

const VISIONS = {
  'docs/vision/product.md': '---\ntitle: Product\n---\n\n# Product\n\n### PV-01 · Prove "it" for $1 & more\n',
  'docs/vision/software-architecture.md': '---\ntitle: Software\n---\n\n# Software\n',
  'docs/vision/information-architecture.md': '---\ntitle: Information\n---\n\n# Information\n',
  'docs/vision/principles.md': '---\ntitle: Principles\n---\n\n# Principles\n',
};
const TEXTS = ['# Product\n\n### PV-01 · Prove "it" for $1 & more', '# Software', '# Information', '# Principles'];

const startClaude = (command: string, project: string): Outcome =>
  runShell(command, { cwd: temporaryFolder(), env: { CLAUDE_PROJECT_DIR: project } });

const claudeContextOf = ({ stdout }: Outcome): unknown => {
  const { hookSpecificOutput } = JSON.parse(stdout) as { hookSpecificOutput: Record<string, unknown> };
  return hookSpecificOutput;
};

describe('success cases', () => {
  it.each(['Explore', 'Plan'])('gives a Claude Code %s subagent every vision without its front matter', (type) => {
    // ARRANGE
    const project = smallProject(VISIONS);
    const commands = startsFor(type, CLAUDE_HOOKS);
    const expected = TEXTS.map((additionalContext) => ({ hookEventName: 'SubagentStart', additionalContext }));

    // ACT
    const outcomes = commands.map((command) => startClaude(command, project));

    // ASSERT
    expect([...new Set(outcomes.map(({ status }) => status))]).toEqual([0]);
    expect(outcomes.map(claudeContextOf)).toEqual(expect.arrayContaining(expected));
  });

  it('gives a GitHub Copilot subagent every vision through one hook', () => {
    // ARRANGE
    const cwd = smallProject(VISIONS);
    const commands = startsFor('explore', COPILOT_HOOKS);

    // ACT
    const outcomes = commands.map((command) => runShell(command, { cwd }));
    const context = JSON.parse(outcomes[0]?.stdout ?? '') as { additionalContext: string };

    // ASSERT
    expect(outcomes.map(({ status }) => status)).toEqual([0]);
    expect(Object.keys(context)).toEqual(['additionalContext']);
    for (const text of TEXTS) expect(context.additionalContext).toContain(text);
    expect(context.additionalContext).not.toContain('title:');
  });
});

describe('failure cases', () => {
  it.each([
    ['missing', {}],
    ['empty', { 'docs/vision/product.md': '---\ntitle: Product\n---\n' }],
  ])('starts the subagent all the same when a vision is %s, and names the file', (_label, product) => {
    // ARRANGE
    const { 'docs/vision/product.md': _left, ...others } = VISIONS;
    const cwd = smallProject({ ...others, ...product });
    const [command = ''] = startsFor('explore', COPILOT_HOOKS);

    // ACT
    const outcome = runShell(command, { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('docs/vision/product.md');
    for (const text of TEXTS.slice(1)) expect(outcome.stdout).toContain(text);
  });
});

describe('edge cases', () => {
  it('starts no hook for a subagent that reads the guide itself', () => {
    // ARRANGE
    const type = 'general-purpose';

    // ACT
    const commands = [...startsFor(type, CLAUDE_HOOKS), ...startsFor(type, COPILOT_HOOKS)];

    // ASSERT
    expect(commands).toEqual([]);
  });
});
