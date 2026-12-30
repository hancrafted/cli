import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONFIG_FILE,
  git,
  MARKDOWN_CONFIG_FILE,
  runHancrafted,
  temporaryFolder,
  writeFiles,
} from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const REQUIRED_ADR = '.archgate/adrs/HADR-001-adr-content.md';
const STALE_INSTRUCTION = 'Run these steps against the live system first.';
const STALE_DATE_CONFIG = `frontmatter:
  rules:
    - ruleId: runbooks
      folders: [docs/runbooks/]
      intent: A runbook says how long it holds.
      assess:
        stale: ${STALE_INSTRUCTION}
      fields:
        stale_after: { presence: required, format: datetime }
`;
const NOTES_CONFIG = `body-structure:
  rules:
    - ruleId: notes
      folders: [docs/notes/]
      intent: A note opens with a title.
      maxLevel: 2
      headings:
        - { purpose: heading, level: 1 }
`;

function temporaryRepository(): string {
  const folder = temporaryFolder();
  git(folder, 'init', '--quiet');
  return folder;
}

describe('success cases', () => {
  it('lets the command work in the current folder and exits with its 0', () => {
    // ARRANGE
    const cwd = temporaryRepository();

    // ACT
    const outcome = runHancrafted(['adr', 'sync'], { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(existsSync(join(cwd, REQUIRED_ADR))).toBe(true);
  });

  it('hands standard input to the command', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const file = 'docs/runbooks/restart.md';
    writeFiles(cwd, {
      [MARKDOWN_CONFIG_FILE]: STALE_DATE_CONFIG,
      [file]: '---\nstale_after: 2000-01-01T00:00:00Z\n---\n\nRestart it.\n',
    });
    const input = JSON.stringify({ tool_input: { file_path: join(cwd, file) } });

    // ACT
    const outcome = runHancrafted(['markdown', 'assess', '--hook'], { cwd, input });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: expect.stringContaining(STALE_INSTRUCTION), stderr: '' });
  });

  it('writes the version that it prints into the config of a new project', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const printed = runHancrafted(['version'], { cwd }).stdout.trim();

    // ACT
    const outcome = runHancrafted(['init', 'render', 'project'], { cwd });
    const config: unknown = JSON.parse(readFileSync(join(cwd, 'project', 'target', CONFIG_FILE), 'utf8'));

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(printed).not.toBe('');
    expect(config).toHaveProperty('hancraftedVersion', printed);
  });
});

describe('failure cases', () => {
  it('exits with the 1 of a command whose check found something', () => {
    // ARRANGE
    const cwd = temporaryRepository();

    // ACT
    const outcome = runHancrafted(['adr', 'sync', '--check'], { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(REQUIRED_ADR);
  });

  it('exits with the 2 of a command that refuses its arguments', () => {
    // ARRANGE
    const cwd = temporaryRepository();

    // ACT
    const outcome = runHancrafted(['adr', 'sync', '--pack', 'no-such-pack'], { cwd });

    // ASSERT
    expect(outcome.status).toBe(2);
    expect(outcome.stderr).toContain('no-such-pack');
  });

  it('exits with the 3 of a command that misses a tool on the machine', () => {
    // ARRANGE
    const cwd = temporaryRepository();
    runHancrafted(['adr', 'sync'], { cwd });
    const env = { PATH: temporaryFolder() };

    // ACT
    const outcome = runHancrafted(['adr', 'check'], { cwd, env });

    // ASSERT
    expect(outcome.status).toBe(3);
    expect(outcome.stderr).toContain('archgate');
  });
});

describe('edge cases', () => {
  it('hands over an argument with spaces and signs as one argument', () => {
    // ARRANGE
    const cwd = temporaryRepository();
    const argument = 'Two Words & "quotes" *';

    // ACT
    const outcome = runHancrafted(['adr', 'sync', '--pack', 'hmod', '--pack', argument], { cwd });

    // ASSERT
    expect(outcome.stderr).toContain(argument);
  });

  it('hands over an empty argument, which a command without arguments refuses', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const withoutArgument = 0;
    const withEmptyArgument = 2;

    // ACT
    const outcomes = [runHancrafted(['slot'], { cwd }), runHancrafted(['slot', ''], { cwd })];

    // ASSERT
    expect(outcomes.map(({ status }) => status)).toEqual([withoutArgument, withEmptyArgument]);
  });

  it('prints an answer to the end that is much longer than a pipe holds', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const noteCount = 2_000;
    const notes = Array.from({ length: noteCount }, (_, index) => [`docs/notes/note-${index}.md`, 'No title.\n']);
    writeFiles(cwd, { [MARKDOWN_CONFIG_FILE]: NOTES_CONFIG, ...Object.fromEntries(notes) });
    const pipeCapacityCharacters = 64 * 1024;

    // ACT
    const outcome = runHancrafted(['markdown', 'check'], { cwd });
    const report: unknown = JSON.parse(outcome.stdout);

    // ASSERT
    expect(outcome.stdout.length).toBeGreaterThan(4 * pipeCapacityCharacters);
    expect(report).toHaveProperty('result.files.length', noteCount);
  });

  it('offers no unreleased ADR pack outside the repository that holds it', () => {
    // ARRANGE
    const cwd = temporaryFolder();

    // ACT
    const outcome = runHancrafted(['adr', 'packs', 'list'], { cwd });

    // ASSERT
    expect(outcome.stdout).toContain('core');
    expect(outcome.stdout).not.toContain('unreleased');
  });
});
