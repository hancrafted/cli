import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { changedFiles, fixtureFolder, runFailure, runMetadata } from './metadata.pure.ts';

describe('runMetadata', () => {
  it('exposes the tool calls and written files a code grader reads from context.metadata', () => {
    // ARRANGE
    const result = {
      output: 'done',
      toolCalls: [{ name: 'Write', input: { file_path: 'out/a.md' } }],
      toolCallsObserved: true,
      files: { 'out/a.md': 'hello' },
      exitCode: 0,
      stderr: '',
      timedOut: false,
    };

    // ACT
    const metadata = runMetadata(result);

    // ASSERT
    expect(metadata).toEqual({
      toolCalls: result.toolCalls,
      toolCallsObserved: true,
      files: result.files,
      exitCode: 0,
      stderr: '',
      timedOut: false,
    });
  });
});

describe('fixtureFolder', () => {
  it('resolves a fixture name under the skill folder fixtures/', () => {
    expect(fixtureFolder('/repo/evals/skills/refine', 'saved-profile-expired')).toBe(
      '/repo/evals/skills/refine/fixtures/saved-profile-expired',
    );
  });

  it('resolves a relative skill folder, so EVALS_SKILL_DIR need not be absolute', () => {
    const folder = fixtureFolder('evals/skills/refine', 'saved-profile-expired');

    expect(folder).toBe(path.resolve('evals/skills/refine/fixtures/saved-profile-expired'));
  });

  it.each(['../secrets', 'a/../../b', '/etc', ''])('refuses %j, which leaves fixtures/', (name) => {
    expect(() => fixtureFolder('/repo/evals/skills/refine', name)).toThrow(/fixture/);
  });
});

describe('runFailure', () => {
  const ok = {
    output: 'a round',
    toolCalls: [],
    toolCallsObserved: true,
    files: {},
    exitCode: 0,
    stderr: '',
    timedOut: false,
  };

  it('names no failure for a run that exited cleanly with output', () => {
    // ACT
    const failure = runFailure(ok);

    // ASSERT
    expect(failure).toBeUndefined();
  });

  it.each([
    ['timed out', { timedOut: true }],
    ['exit 2', { exitCode: 2 }],
    ['empty output', { output: '  \n' }],
  ])('names %s as a failed run, so a negative grader cannot pass on nothing', (reason, change) => {
    // ACT
    const failure = runFailure({ ...ok, ...change });

    // ASSERT
    expect(failure).toBe(`run failed: ${reason}`);
  });
});

describe('changedFiles', () => {
  it('keeps the files the run added or changed and drops the ones the fixture already held', () => {
    // ARRANGE
    const before = { 'NOTE.md': 'a saved note\n', 'docs/keep.md': 'same\n', 'docs/edit.md': 'old\n' };
    const after = { ...before, 'docs/edit.md': 'new\n', 'out/result.md': 'written\n' };

    // ACT
    const files = changedFiles(before, after);

    // ASSERT
    expect(files).toEqual({ 'docs/edit.md': 'new\n', 'out/result.md': 'written\n' });
  });

  it('returns nothing when the run left the workspace as it found it', () => {
    // ARRANGE
    const before = { 'NOTE.md': 'a saved note\n' };

    // ACT
    const files = changedFiles(before, { ...before });

    // ASSERT
    expect(files).toEqual({});
  });
});
