import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  commandLine,
  CONFIG_FILE,
  isolatedEnvironment,
  MARKDOWN_CONFIG_FILE,
  runHancrafted,
  temporaryFolder,
  writeFiles,
} from '../../../tooling/acceptance/hancrafted.ts';

const NOTES_CONFIG = `markdown:
  bodyStructure:
    rules:
      - ruleId: notes
        folders: [docs/notes/]
        intent: A note opens with a title.
        maxLevel: 2
        headings:
          - { purpose: heading, level: 1 }
`;

const STALE_INSTRUCTION = 'Run these steps against the live system first.';
const RUNBOOKS_CONFIG = `markdown:
  frontmatter:
    rules:
      - ruleId: runbooks
        folders: [docs/]
        intent: A runbook says how long it holds
        staleInstruction: ${STALE_INSTRUCTION}
        fields:
          stale_after: { presence: required, format: datetime }
`;
const PIPE_CAPACITY_CHARACTERS = 64 * 1024;
const WAIT_LIMIT = { timeout: 60_000, killSignal: 'SIGKILL' } as const;

describe('success cases', () => {
  it.each(['version', '--version', '-V'])('prints only a semantic version for %s', (word) => {
    // ARRANGE
    const cwd = temporaryFolder();
    const semanticVersion = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?\n$/;

    // ACT
    const outcome = runHancrafted([word], { cwd });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: expect.stringMatching(semanticVersion), stderr: '' });
  });

  it('writes the version that it prints into the config of a new project', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const printed = runHancrafted(['version'], { cwd }).stdout.trim();

    // ACT
    const outcome = runHancrafted(['init', 'render', 'project'], { cwd });
    const config: unknown = parse(readFileSync(join(cwd, 'project', 'target', CONFIG_FILE), 'utf8'));

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(printed).not.toBe('');
    expect(config).toHaveProperty('hancraftedVersion', printed);
  });
});

describe('failure cases', () => {
  it('prints a report to the end that is much longer than a pipe holds', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const noteCount = 2_000;
    const notes = Array.from({ length: noteCount }, (_, index) => [`docs/notes/note-${index}.md`, 'No title.\n']);
    writeFiles(cwd, { [MARKDOWN_CONFIG_FILE]: NOTES_CONFIG, ...Object.fromEntries(notes) });

    // ACT
    const outcome = runHancrafted(['markdown', 'check'], { cwd });
    const report: unknown = JSON.parse(outcome.stdout);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout.length).toBeGreaterThan(4 * PIPE_CAPACITY_CHARACTERS);
    expect(report).toHaveProperty('result.files.length', noteCount);
  });
});

describe('edge cases', () => {
  it.each(['--version', '-V'])('prints the same version for %s as for the command', (option) => {
    // ARRANGE
    const cwd = temporaryFolder();
    const ofTheCommand = runHancrafted(['version'], { cwd });

    // ACT
    const outcome = runHancrafted([option], { cwd });

    // ASSERT
    expect(outcome).toEqual(ofTheCommand);
  });

  it('reads standard input to the end that is much longer than a pipe holds', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const file = 'docs/restart.md';
    writeFiles(cwd, {
      [MARKDOWN_CONFIG_FILE]: RUNBOOKS_CONFIG,
      [file]: '---\nstale_after: 2000-01-01T00:00:00Z\n---\n\nRestart it.\n',
    });
    const content = 'x'.repeat(5 * PIPE_CAPACITY_CHARACTERS);
    const input = JSON.stringify({ tool_input: { content, file_path: join(cwd, file) } });

    // ACT
    const outcome = runHancrafted(['markdown', 'assess', '--hook'], { cwd, input });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: expect.stringContaining(STALE_INSTRUCTION), stderr: '' });
  });

  it.each([[['version']], [['slot', '--help']]])('ends %j while standard input stays open', async (args) => {
    // ARRANGE
    const [program, line] = commandLine(...args);
    const options = { cwd: temporaryFolder(), env: isolatedEnvironment(), ...WAIT_LIMIT };
    const endedByItself = [0, null];

    // ACT
    const child = spawn(program, line, { ...options, stdio: ['pipe', 'ignore', 'ignore'] });
    const statusAndSignal = await once(child, 'exit');

    // ASSERT
    expect(statusAndSignal).toEqual(endedByItself);
  });
});
