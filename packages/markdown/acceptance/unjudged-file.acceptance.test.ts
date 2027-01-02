import { chmodSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  MARKDOWN_CONFIG_FILE,
  runHancrafted,
  temporaryFolder,
  writeFiles,
} from '../../../tooling/acceptance/hancrafted.ts';

const LOCKED = 'docs/locked.md';
const RULES_THAT_READ_EVERY_DOCUMENT = `markdown:
  bodyStructure:
    rules:
      - ruleId: notes
        documentTypes: [note]
        intent: Notes stay flat
        maxLevel: 2
  frontmatter:
    rules:
      - ruleId: docs
        folders: [docs/]
        intent: A drifted document is worse than none
        fields:
          stale_after: { format: datetime, presence: required }
  indexes:
    folders:
      docs/:
`;

function projectWith(files: Readonly<Record<string, string>>): string {
  const project = temporaryFolder();
  writeFiles(project, {
    [MARKDOWN_CONFIG_FILE]: RULES_THAT_READ_EVERY_DOCUMENT,
    'docs/good.md': '---\nstale_after: 2999-01-01T00:00:00Z\n---\n',
    ...files,
  });
  return project;
}

function lock(path: string): void {
  chmodSync(path, 0o000);
  onTestFinished(() => chmodSync(path, 0o755));
}

function projectWithLockedFile(): string {
  const project = projectWith({ [LOCKED]: '# Untyped\n' });
  lock(join(project, LOCKED));
  return project;
}

describe('success cases', () => {
  it('answers a query for a file that it cannot read, because a query opens no document', () => {
    // ARRANGE
    const cwd = projectWithLockedFile();
    const governed = { governance: 'governed', path: LOCKED };

    // ACT
    const outcome = runHancrafted(['markdown', 'query', LOCKED], { cwd });

    // ASSERT
    expect(outcome).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(outcome.stdout).result).toMatchObject(governed);
  });
});

describe('failure cases', () => {
  it.each(['check', 'audit', 'index'])('gives no answer for %s with a governed file that it cannot read', (command) => {
    // ARRANGE
    const cwd = projectWithLockedFile();
    const filesBefore = readdirSync(join(cwd, 'docs'));

    // ACT
    const outcome = runHancrafted(['markdown', command], { cwd });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stdout).toBe('');
    expect(outcome.stderr).toContain(LOCKED);
    expect(readdirSync(join(cwd, 'docs'))).toEqual(filesBefore);
  });

  it('does not let the agent proceed with a governed file that assess cannot read', () => {
    // ARRANGE
    const cwd = projectWithLockedFile();
    const agentAction = 'FIX_FILE';

    // ACT
    const outcome = runHancrafted(['markdown', 'assess', LOCKED], { cwd });

    // ASSERT
    expect(JSON.parse(outcome.stdout).result.modules).toEqual([expect.objectContaining({ agentAction })]);
  });
});

describe('edge cases', () => {
  it('gives no answer for a corpus with a link to a file outside the root', () => {
    // ARRANGE
    const outside = temporaryFolder();
    writeFiles(outside, { 'private.md': '# Outside\n' });
    const cwd = projectWith({});
    symlinkSync(join(outside, 'private.md'), join(cwd, 'docs/linked.md'));

    // ACT
    const outcome = runHancrafted(['markdown', 'check'], { cwd });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stdout).toBe('');
  });

  it('gives no answer for a corpus with a folder that it cannot read', () => {
    // ARRANGE
    const cwd = projectWith({ 'locked/note.md': '# Untyped\n' });
    lock(join(cwd, 'locked'));

    // ACT
    const outcome = runHancrafted(['markdown', 'check'], { cwd });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stdout).toBe('');
  });
});
