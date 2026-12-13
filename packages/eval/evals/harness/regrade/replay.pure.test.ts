import { describe, expect, it } from 'vitest';
import { lastRunName, replayOf } from './replay.pure.ts';

const row = (provider: string, prompt: string, output: string) => ({
  provider: { id: provider, label: provider },
  prompt: { raw: prompt },
  vars: { message: prompt, fixture: 'f', __repeatIndex: 0 },
  response: { output, metadata: { files: { 'out.md': output } } },
});

const labeled = <T extends { provider: { id: string } }>(stored: T, label: string) => ({
  ...stored,
  provider: { ...stored.provider, label },
});

describe('lastRunName', () => {
  it('picks the latest run folder, which sorts last', () => {
    expect(lastRunName(['2026-12-09T10-00-00Z-aaaaaaaa', '2026-12-10T09-00-00Z-bbbbbbbb'])).toBe(
      '2026-12-10T09-00-00Z-bbbbbbbb',
    );
  });

  it('refuses when there is no run to re-grade', () => {
    expect(() => lastRunName([])).toThrow(/no run to re-grade/);
  });
});

describe('replayOf', () => {
  const saved = { results: { results: [row('fake', 'p', 'one'), row('fake', 'p', 'two')] } };

  it('hands the stored rows of one case out in order, one per repeat', () => {
    const replay = replayOf(saved);
    const key = { provider: 'fake', prompt: 'p', vars: { message: 'p', fixture: 'f' } };

    expect(replay.next(key)?.output).toBe('one');
    expect(replay.next(key)?.output).toBe('two');
    expect(replay.next(key)).toBeUndefined();
  });

  it('keeps the stored metadata, so code graders read the same tool calls and files', () => {
    const replay = replayOf(saved);

    const stored = replay.next({ provider: 'fake', prompt: 'p', vars: { fixture: 'f', message: 'p' } });

    expect(stored?.metadata).toEqual({ files: { 'out.md': 'one' } });
  });

  it('tells cases apart by provider, prompt and vars', () => {
    const replay = replayOf({ results: { results: [row('claude', 'p', 'a'), row('copilot', 'p', 'b')] } });

    expect(replay.next({ provider: 'copilot', prompt: 'p', vars: { message: 'p', fixture: 'f' } })?.output).toBe('b');
    expect(replay.next({ provider: 'claude', prompt: 'q', vars: { message: 'q', fixture: 'f' } })).toBeUndefined();
  });

  it('keeps two providers of one agent apart by label, since they share an id', () => {
    const replay = replayOf({
      results: {
        results: [
          labeled(row('agent:claude', 'p', 'on sonnet'), 'sonnet'),
          labeled(row('agent:claude', 'p', 'on opus'), 'opus'),
        ],
      },
    });
    const vars = { message: 'p', fixture: 'f' };

    expect(replay.next({ provider: 'opus', prompt: 'p', vars })?.output).toBe('on opus');
    expect(replay.next({ provider: 'sonnet', prompt: 'p', vars })?.output).toBe('on sonnet');
  });

  it('falls back to the provider id for a row without a label', () => {
    const unlabeled = { ...row('agent:fake', 'p', 'x'), provider: { id: 'agent:fake' } };
    const replay = replayOf({ results: { results: [unlabeled] } });

    expect(replay.next({ provider: 'agent:fake', prompt: 'p', vars: { message: 'p', fixture: 'f' } })?.output).toBe(
      'x',
    );
  });

  it('carries the stored error of a row whose run failed', () => {
    const replay = replayOf({ results: { results: [{ ...row('fake', 'p', 'x'), error: 'run failed: exit 1' }] } });

    expect(replay.next({ provider: 'fake', prompt: 'p', vars: { message: 'p', fixture: 'f' } })?.error).toBe(
      'run failed: exit 1',
    );
  });

  it('finds a case whose var is a file:// path in the stored row but the file text at call time', () => {
    const stored = row('fake', 'p', 'x');
    stored.vars = { ...stored.vars, rubric: 'file:///old/checkout/graders/llm-judge/a.md' } as never;
    const replay = replayOf({ results: { results: [stored] } });
    const vars = { message: 'p', fixture: 'f', rubric: 'A pass: the round asks a question.' };

    expect(replay.next({ provider: 'fake', prompt: 'p', vars })?.output).toBe('x');
  });

  it('still tells cases apart by the vars that are not file:// paths', () => {
    const stored = row('fake', 'p', 'x');
    stored.vars = { ...stored.vars, rubric: 'file:///old/checkout/graders/llm-judge/a.md' } as never;
    const replay = replayOf({ results: { results: [stored] } });
    const vars = { message: 'p', fixture: 'other', rubric: 'A pass: the round asks a question.' };

    expect(replay.next({ provider: 'fake', prompt: 'p', vars })).toBeUndefined();
  });

  it('refuses a file that is not promptfoo output', () => {
    expect(() => replayOf({ nope: true })).toThrow(/promptfoo/);
  });
});
