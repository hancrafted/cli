import { describe, expect, it } from 'vitest';
import grade from './wrote-result.ts';

const write = { name: 'Write', input: { file_path: 'out/result.md' } };
const run = (files: Record<string, string>, toolCalls: { name: string; input: unknown }[]) =>
  grade('', { metadata: { files, toolCalls } });

describe('fake-cli wrote-result', () => {
  it('passes a run that wrote out/result.md with the fake cli line and called Write', () => {
    expect(run({ 'out/result.md': 'fake cli was here' }, [write]).pass).toBe(true);
  });

  it('fails a run that wrote the file without a Write tool call', () => {
    expect(run({ 'out/result.md': 'fake cli was here' }, []).pass).toBe(false);
  });

  it('fails a run whose out/result.md lacks the fake cli line', () => {
    expect(run({ 'out/result.md': 'something else' }, [write]).pass).toBe(false);
  });

  it('fails a run that left no out/result.md', () => {
    expect(run({}, [write]).pass).toBe(false);
  });

  it('fails a run that left no metadata', () => {
    expect(grade('', {}).pass).toBe(false);
  });
});
