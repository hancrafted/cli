import { describe, expect, it } from 'vitest';
import { fixtureFolder, runMetadata } from './metadata.pure.ts';

describe('runMetadata', () => {
  it('exposes the tool calls and written files a code grader reads from context.metadata', () => {
    // ARRANGE
    const result = {
      output: 'done',
      toolCalls: [{ name: 'Write', input: { file_path: 'out/a.md' } }],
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

  it.each(['../secrets', 'a/../../b', '/etc', ''])('refuses %j, which leaves fixtures/', (name) => {
    expect(() => fixtureFolder('/repo/evals/skills/refine', name)).toThrow(/fixture/);
  });
});
