import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = 'scripts/subagent-context.ts';
const PART_LIMIT_CHARACTERS = 10_000;

interface Hook {
  readonly command: string;
}

const claude = JSON.parse(readFileSync('.claude/settings.json', 'utf8')) as {
  hooks: { SubagentStart: { matcher: string; hooks: Hook[] }[] };
};
const copilot = JSON.parse(readFileSync('.github/hooks/subagent-context.json', 'utf8')) as {
  hooks: { subagentStart: (Hook & { matcher: string; cwd: string })[] };
};
const [claudeStart] = claude.hooks.SubagentStart;
const [copilotStart] = copilot.hooks.subagentStart;
const CLAUDE_COMMANDS = claudeStart?.hooks.map(({ command }) => command) ?? [];
const COPILOT_COMMAND = copilotStart?.command ?? '';

const GUIDE = `# Guide

<!-- visions:start -->

## Visions

#### PV-01 · Prove it for $1 & "more"

<!-- visions:end -->

By hand.

<!-- principles:start -->

- \`principle-ask\` - Ask first.

<!-- principles:end -->
`;
const VISIONS = '## Visions\n\n#### PV-01 · Prove it for $1 & "more"';
const PRINCIPLES = '- `principle-ask` - Ask first.';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function project(guide?: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'subagent context-'));
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(join(folder, 'scripts'));
  cpSync(SCRIPT, join(folder, SCRIPT));
  if (guide !== undefined) writeFileSync(join(folder, 'AGENTS.md'), guide);
  return folder;
}

function run(command: string, folder: string, cwd = folder): { code: number | null; out: string } {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: folder };
  const result = spawnSync('sh', ['-c', command], { cwd, encoding: 'utf8', env });
  return { code: result.status, out: result.stdout };
}

const forClaude = (additionalContext: string): string =>
  `${JSON.stringify({ hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext } })}\n`;
const forCopilot = (additionalContext: string): string => `${JSON.stringify({ additionalContext })}\n`;

function between(name: string): string {
  const guide = readFileSync('AGENTS.md', 'utf8');
  const start = `<!-- ${name}:start -->`;
  return guide.slice(guide.indexOf(start) + start.length, guide.indexOf(`<!-- ${name}:end -->`)).trim();
}

describe('success cases', () => {
  it('gives a Claude Code subagent each part through a hook of its own, and nothing else of the guide', () => {
    // ARRANGE
    const folder = project(GUIDE);
    const expected = [VISIONS, PRINCIPLES].map((text) => ({ code: 0, out: forClaude(text) }));
    // ACT
    const actual = CLAUDE_COMMANDS.map((command) => run(command, folder, tmpdir()));
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('gives a GitHub Copilot subagent both parts through one hook', () => {
    // ARRANGE
    const folder = project(GUIDE);
    const expected = { code: 0, out: forCopilot(`${VISIONS}\n\n${PRINCIPLES}`) };
    // ACT
    const actual = run(COPILOT_COMMAND, folder);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('delivers the visions and the principles of this repository unchanged', () => {
    // ARRANGE
    const [visions, principles] = [between('visions'), between('principles')];
    // ACT
    const actual = [...CLAUDE_COMMANDS, COPILOT_COMMAND].map((command) => run(command, process.cwd()).out);
    // ASSERT
    expect(actual).toEqual([forClaude(visions), forClaude(principles), forCopilot(`${visions}\n\n${principles}`)]);
    expect(visions).toContain('#### PV-01 · ');
    expect(principles).toContain('- `principle-');
    expect(Math.max(visions.length, principles.length)).toBeLessThanOrEqual(PART_LIMIT_CHARACTERS);
  });

  it('starts for the subagents that do not load the guide', () => {
    // ARRANGE
    const types = ['explore', 'research', 'rubber-duck', 'code-review', 'general-purpose'];
    const wholeName = new RegExp(`^(?:${copilotStart?.matcher})$`);
    // ACT
    const actual = types.filter((type) => wholeName.test(type));
    // ASSERT
    expect(claudeStart?.matcher).toBe('Explore|Plan');
    expect(copilotStart?.cwd).toBe('.');
    expect(actual).toEqual(['explore', 'research', 'rubber-duck', 'code-review']);
  });
});

describe('failure cases', () => {
  it.each([
    ['is missing', PRINCIPLES],
    ['is empty', '<!-- visions:start -->\n\n<!-- visions:end -->\n'],
  ])('tells the subagent when a block %s, and does not fail', (_name, guide) => {
    // ARRANGE
    const folder = project(guide);
    const message = 'AGENTS.md has no text in a visions block, so you started without it. Say so in your answer.';
    // ACT
    const actual = run(CLAUDE_COMMANDS[0] ?? '', folder);
    // ASSERT
    expect(actual).toEqual({ code: 0, out: forClaude(message) });
  });

  it('fails and prints nothing when there is no guide', () => {
    // ARRANGE
    const folder = project();
    // ACT
    const actual = run(COPILOT_COMMAND, folder);
    // ASSERT
    expect(actual).toEqual({ code: 1, out: '' });
  });
});

describe('edge cases', () => {
  it('still delivers the principles when the visions are missing', () => {
    // ARRANGE
    const folder = project(GUIDE.replaceAll('visions', 'sights'));
    // ACT
    const actual = run(COPILOT_COMMAND, folder);
    // ASSERT
    expect(actual.code).toBe(0);
    expect(actual.out).toContain('no text in a visions block');
    expect(actual.out).toContain('Ask first.');
  });
});
