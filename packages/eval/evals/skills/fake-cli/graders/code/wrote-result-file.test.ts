import { describe, expect, it } from 'vitest';
import grade from './wrote-result-file.ts';

const wrote = { files: { 'out/result.md': 'written by the fake cli\n' }, toolCalls: [{ name: 'Write', input: {} }] };

describe('wrote-result-file', () => {
  it('passes a run that wrote out/result.md through a Write call', () => {
    expect(grade('', { metadata: { ...wrote, toolCallsObserved: true } }).pass).toBe(true);
  });

  it.each([
    ['no file', { files: {}, toolCalls: [{ name: 'Write', input: {} }] }],
    ['no Write call', { files: wrote.files, toolCalls: [] }],
    ['no metadata', undefined],
  ])('fails a run with %s', (_label, metadata) => {
    expect(grade('', { metadata }).pass).toBe(false);
  });
});
