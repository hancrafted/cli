import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONFIG_FILE,
  MARKDOWN_CONFIG_FILE,
  runHancrafted,
  temporaryFolder,
  writeFiles,
} from '../../../tooling/acceptance/hancrafted.ts';

const NOTES_CONFIG = `body-structure:
  rules:
    - ruleId: notes
      folders: [docs/notes/]
      intent: A note opens with a title.
      maxLevel: 2
      headings:
        - { purpose: heading, level: 1 }
`;

describe('success cases', () => {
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
  it('prints a report to the end that is much longer than a pipe holds', () => {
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
    expect(outcome.status).toBe(1);
    expect(outcome.stdout.length).toBeGreaterThan(4 * pipeCapacityCharacters);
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
});
