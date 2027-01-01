import { describe, expect, it } from 'vitest';

import { changedFiles, changedRefs, removedFiles, runFailure, runMetadata } from './run-metadata.pure.ts';

const ok = {
  output: 'a round',
  toolCalls: [],
  toolCallsObserved: true,
  files: {},
  removedFiles: [],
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
      removedFiles: ['old.md'],
      changedRefs: ['refs/heads/x'],
      exitCode: 0,
      stderr: '',
      timedOut: false,
    };
    const expected = {
      toolCalls: result.toolCalls,
      skillCalls: [],
      toolCallsObserved: true,
      files: result.files,
      removedFiles: ['old.md'],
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

  it.each(['Skill', 'skill'])(
    "lists each %s call by the skill's name, for promptfoo's skill-used assertion",
    (tool) => {
      // ARRANGE
      const input = { skill: 'cleanup' };
      const toolCalls = [
        { name: tool, input },
        { name: 'Bash', input: { command: 'ls' } },
      ];

      // ACT
      const { skillCalls } = runMetadata({ ...ok, toolCalls });

      // ASSERT
      expect(skillCalls).toEqual([{ name: 'cleanup', input }]);
    },
  );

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
    const before = { 'NOTE.md': 'a saved note\n', 'docs/keep.md': 'same\n', 'docs/edit.md': 'old\n' };
    const after = { ...before, 'docs/edit.md': 'new\n', 'out/result.md': 'written\n' };
    const expected = { 'docs/edit.md': 'new\n', 'out/result.md': 'written\n' };

    // ACT
    const files = changedFiles(before, after);

    // ASSERT
    expect(files).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('lists the files the run deleted, sorted', () => {
    // ARRANGE
    const before = { 'b.md': '1', 'a.md': '2', 'keep.md': '3' };
    const after = { 'keep.md': '3', 'new.md': '4' };

    // ACT
    const removed = removedFiles(before, after);

    // ASSERT
    expect(removed).toEqual(['a.md', 'b.md']);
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
  it('returns nothing when the run left the workspace as it found it', () => {
    // ARRANGE
    const before = { 'NOTE.md': 'a saved note\n' };

    // ACT
    const files = changedFiles(before, { ...before });

    // ASSERT
    expect(files).toEqual({});
  });
});
