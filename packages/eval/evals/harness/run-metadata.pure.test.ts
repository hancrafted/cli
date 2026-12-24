import { describe, expect, it } from 'vitest';
import { changedRefs, runFailure, runMetadata, workspaceChanges } from './run-metadata.pure.ts';

const ok = {
  output: 'a round',
  toolCalls: [],
  toolCallsObserved: true,
  files: {},
  removedFiles: [],
  unshownFiles: [],
  changedRefs: [],
  exitCode: 0,
  stderr: '',
  timedOut: false,
};

describe('success cases', () => {
  it('exposes the tool calls and written files a code grader reads from context.metadata', () => {
    // ARRANGE
    const result = {
      output: 'done',
      toolCalls: [{ name: 'Write', input: { file_path: 'out/a.md' } }],
      toolCallsObserved: true,
      files: { 'out/a.md': 'hello' },
      removedFiles: ['out/b.md'],
      unshownFiles: ['out/big.json'],
      changedRefs: ['refs/heads/x'],
      exitCode: 0,
      stderr: '',
      timedOut: false,
    };
    const expected = {
      toolCalls: result.toolCalls,
      toolCallsObserved: true,
      files: result.files,
      removedFiles: ['out/b.md'],
      unshownFiles: ['out/big.json'],
      changedRefs: ['refs/heads/x'],
      exitCode: 0,
      stderr: '',
      timedOut: false,
    };

    // ACT
    const metadata = runMetadata(result);

    // ASSERT
    expect(metadata).toEqual(expected);
  });

  it('names no failure for a run that exited cleanly with output', () => {
    // ARRANGE
    const run = ok;

    // ACT
    const failure = runFailure(run);

    // ASSERT
    expect(failure).toBeUndefined();
  });

  it('keeps the files the run added or changed and drops the ones the fixture already held', () => {
    // ARRANGE
    const held = { 'NOTE.md': 'a saved note\n', 'docs/keep.md': 'same\n', 'docs/edit.md': 'old\n' };
    const before = { files: held, unshown: [] };
    const after = { files: { ...held, 'docs/edit.md': 'new\n', 'out/result.md': 'written\n' }, unshown: [] };
    const expected = { 'docs/edit.md': 'new\n', 'out/result.md': 'written\n' };

    // ACT
    const { files } = workspaceChanges(before, after);

    // ASSERT
    expect(files).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('names the files the run removed, one that was too large to show included', () => {
    // ARRANGE
    const before = { files: { 'src/b.py': 'b', 'src/a.py': 'a', 'keep.md': 'k' }, unshown: ['big.json'] };
    const after = { files: { 'keep.md': 'k' }, unshown: [] };
    const removed = ['big.json', 'src/a.py', 'src/b.py'];

    // ACT
    const { removedFiles } = workspaceChanges(before, after);

    // ASSERT
    expect(removedFiles).toEqual(removed);
  });

  it('lists the refs the run created, moved or deleted, sorted', () => {
    // ARRANGE
    const before = { 'refs/heads/a': '1', 'refs/heads/b': '2', 'refs/heads/c': '3' };
    const after = { 'refs/heads/a': '1', 'refs/heads/b': '9', 'refs/heads/d': '4' };

    // ACT
    const changed = changedRefs(before, after);

    // ASSERT
    expect(changed).toEqual(['refs/heads/b', 'refs/heads/c', 'refs/heads/d']);
  });

  it.each([
    ['timed out', { timedOut: true }],
    ['exit 2', { exitCode: 2 }],
    ['empty output', { output: '  \n' }],
  ])('names %s as a failed run, so a negative grader cannot pass on nothing', (reason, change) => {
    // ARRANGE
    const expected = `run failed: ${reason}`;

    // ACT
    const failure = runFailure({ ...ok, ...change });

    // ASSERT
    expect(failure).toBe(expected);
  });
});

describe('edge cases', () => {
  it('returns nothing when the run left the workspace as it found it, a file too large to show included', () => {
    // ARRANGE
    const before = { files: { 'NOTE.md': 'a saved note\n' }, unshown: ['big.json'] };
    const nothing = { files: {}, removedFiles: [], unshownFiles: [] };

    // ACT
    const changes = workspaceChanges(before, structuredClone(before));

    // ASSERT
    expect(changes).toEqual(nothing);
  });

  it('names a file that grew too large to show, and does not call it removed', () => {
    // ARRANGE
    const before = { files: { 'data.json': '[]' }, unshown: [] };
    const after = { files: {}, unshown: ['data.json'] };
    const expected = { files: {}, removedFiles: [], unshownFiles: ['data.json'] };

    // ACT
    const changes = workspaceChanges(before, after);

    // ASSERT
    expect(changes).toEqual(expected);
  });

  it('reads a moved file as one removed and one added', () => {
    // ARRANGE
    const before = { files: { 'src/old.py': 'x' }, unshown: [] };
    const after = { files: { 'src/new.py': 'x' }, unshown: [] };
    const expected = { files: { 'src/new.py': 'x' }, removedFiles: ['src/old.py'], unshownFiles: [] };

    // ACT
    const changes = workspaceChanges(before, after);

    // ASSERT
    expect(changes).toEqual(expected);
  });
});
