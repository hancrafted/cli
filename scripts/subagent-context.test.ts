import { spawnSync } from 'node:child_process';
import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = 'scripts/subagent-context.ts';
const NAMES = ['product', 'software-architecture', 'information-architecture', 'principles'];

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

const textOf = (name: string): string => `# ${name}\n\n### PV-01 · Prove it for $1 & "more"`;
const fileOf = (name: string): string => `---\ntitle: ${name}\n---\n\n${textOf(name)}\n`;
const missing = (name: string): string =>
  `docs/vision/${name}.md is missing or empty, so you started without it. Say so in your answer.`;
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function project(files: Readonly<Record<string, string>>): string {
  const folder = mkdtempSync(join(tmpdir(), 'subagent context-'));
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(join(folder, 'scripts'));
  mkdirSync(join(folder, 'docs/vision'), { recursive: true });
  cpSync(SCRIPT, join(folder, SCRIPT));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, `docs/vision/${name}.md`), text);
  return folder;
}

const ALL = Object.fromEntries(NAMES.map((name) => [name, fileOf(name)]));

function run(command: string, folder: string, cwd = folder): { code: number | null; out: string } {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: folder };
  const result = spawnSync('sh', ['-c', command], { cwd, encoding: 'utf8', env });
  return { code: result.status, out: result.stdout };
}

const forClaude = (additionalContext: string): string =>
  `${JSON.stringify({ hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext } })}\n`;
const forCopilot = (additionalContext: string): string => `${JSON.stringify({ additionalContext })}\n`;

describe('success cases', () => {
  it('gives a Claude Code subagent each file without its frontmatter, through a hook of its own', () => {
    // ARRANGE
    const folder = project(ALL);
    const expected = NAMES.map((name) => ({ code: 0, out: forClaude(textOf(name)) }));
    // ACT
    const actual = CLAUDE_COMMANDS.map((command) => run(command, folder, tmpdir()));
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('gives a GitHub Copilot subagent all files through one hook', () => {
    // ARRANGE
    const folder = project(ALL);
    const expected = { code: 0, out: forCopilot(NAMES.map(textOf).join('\n\n')) };
    // ACT
    const actual = run(COPILOT_COMMAND, folder);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('delivers every file that docs/vision/ of this repository holds', () => {
    // ARRANGE
    const names = globSync('docs/vision/*.md').map((path) => basename(path, '.md'));
    // ACT
    const actual = run(COPILOT_COMMAND, process.cwd()).out;
    // ASSERT
    expect(names.toSorted()).toEqual(NAMES.toSorted());
    expect(actual).toContain('### PV-01 · ');
    expect(actual).toContain('- `principle-');
    expect(actual).not.toContain('is missing or empty');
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
    ['is missing', {}],
    ['is empty', { product: '---\ntitle: Product\n---\n' }],
  ])('tells the subagent when a file %s, and does not fail', (_name, files) => {
    // ARRANGE
    const folder = project(files);
    // ACT
    const actual = run(CLAUDE_COMMANDS[0] ?? '', folder);
    // ASSERT
    expect(actual).toEqual({ code: 0, out: forClaude(missing('product')) });
  });
});

describe('edge cases', () => {
  it('still delivers the other files when one is missing', () => {
    // ARRANGE
    const folder = project({ ...ALL, product: '' });
    const expected = [missing('product'), ...NAMES.slice(1).map(textOf)].join('\n\n');
    // ACT
    const actual = run(COPILOT_COMMAND, folder);
    // ASSERT
    expect(actual).toEqual({ code: 0, out: forCopilot(expected) });
  });
});
