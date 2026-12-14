import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { changedFiles, fixtureFolder, runFailure, runMetadata } from './metadata.pure.ts';

const ok = {
  output: 'a round',
  toolCalls: [],
  toolCallsObserved: true,
  files: {},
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
      exitCode: 0,
      stderr: '',
      timedOut: false,
    };
    const expected = {
      toolCalls: result.toolCalls,
      toolCallsObserved: true,
      files: result.files,
      exitCode: 0,
      stderr: '',
      timedOut: false,
    };

    // ACT
    const metadata = runMetadata(result);

    // ASSERT
    expect(metadata).toEqual(expected);
  });

  it('resolves a fixture name under the skill folder fixtures/', () => {
    // ARRANGE
    const expected = '/repo/evals/skills/refine/fixtures/saved-profile-expired';

    // ACT
    const folder = fixtureFolder('/repo/evals/skills/refine', 'saved-profile-expired');

    // ASSERT
    expect(folder).toBe(expected);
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
  it.each(['../secrets', 'a/../../b', '/etc', ''])('refuses %j, which leaves fixtures/', (name) => {
    // ARRANGE
    const refusal = /fixture/;

    // ACT
    const resolve = () => fixtureFolder('/repo/evals/skills/refine', name);

    // ASSERT
    expect(resolve).toThrow(refusal);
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
  it('resolves a relative skill folder, so EVALS_SKILL_DIR need not be absolute', () => {
    // ARRANGE
    const expected = path.resolve('evals/skills/refine/fixtures/saved-profile-expired');

    // ACT
    const folder = fixtureFolder('evals/skills/refine', 'saved-profile-expired');

    // ASSERT
    expect(folder).toBe(expected);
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
