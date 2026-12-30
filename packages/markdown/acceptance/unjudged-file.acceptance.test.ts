import { chmodSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { runHancrafted, temporaryFolder, writeFiles } from '../../../tooling/acceptance/hancrafted.ts';
import { apply } from '../../../tooling/acceptance/layers.ts';

const LOCKED = 'docs/locked.md';

function projectWith(files: Readonly<Record<string, string>>): string {
  const project = temporaryFolder();
  apply(project, { folder: 'packages/markdown/acceptance/projects/notes-rule/files' });
  writeFiles(project, { 'docs/good.md': '---\ntype: note\n---\n', ...files });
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
  it('gives no answer for a governed file that it cannot read, and names it', () => {
    // ARRANGE
    const cwd = projectWithLockedFile();

    // ACT
    const outcome = runHancrafted(['markdown', 'check'], { cwd });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stdout).toBe('');
    expect(outcome.stderr).toContain(LOCKED);
  });
});

describe('edge cases', () => {
  it('gives no answer for a corpus with a link to a file outside the root', () => {
    // ARRANGE
    const outside = temporaryFolder();
    writeFiles(outside, { 'private.md': '---\ntype: note\n---\n' });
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
