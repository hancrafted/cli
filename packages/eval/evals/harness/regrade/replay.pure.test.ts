import { describe, expect, it } from 'vitest';
import type { RunRow } from '../run-rows.types.ts';
import { lastRunName, replayOf } from './replay.pure.ts';

const VARS = { message: 'p', fixture: 'f' };
const row = (provider: string, output: string, id?: string): RunRow => ({
  provider,
  ...(id === undefined ? {} : { caseId: id }),
  prompt: 'p',
  vars: { ...VARS, __repeatIndex: 0 },
  success: true,
  output,
  metadata: { files: { 'out.md': output } },
  graders: [],
});
const saved = (...rows: RunRow[]) => rows;
const keyOf = (provider: string, id?: string) => ({
  provider,
  prompt: 'p',
  vars: VARS,
  ...(id === undefined ? {} : { id }),
});

describe('success cases', () => {
  it('picks the latest run folder, which sorts last', () => {
    // ARRANGE
    const latest = '2026-12-10T09-00-00Z-bbbbbbbb';

    // ACT
    const picked = lastRunName(['2026-12-09T10-00-00Z-aaaaaaaa', latest]);

    // ASSERT
    expect(picked).toBe(latest);
  });

  it('hands the stored rows of one case out in order, one per repeat', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'one', 'CAL01'), row('fake', 'two', 'CAL01')));
    const expected = ['one', 'two', undefined];

    // ACT
    const outputs = expected.map(() => replay.next(keyOf('fake', 'CAL01'))?.output);

    // ASSERT
    expect(outputs).toEqual(expected);
  });

  it('keeps the stored metadata, so code graders read the same tool calls and files', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'one', 'CAL01')));
    const expected = { files: { 'out.md': 'one' } };

    // ACT
    const stored = replay.next(keyOf('fake', 'CAL01'));

    // ASSERT
    expect(stored?.metadata).toEqual(expected);
  });

  it('gives two cases with the same provider, prompt and vars each its own rows, by case ID', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'from CAL01', 'CAL01'), row('fake', 'from CAL07', 'CAL07')));
    const expected = ['from CAL07', 'from CAL01'];

    // ACT
    const outputs = [replay.next(keyOf('fake', 'CAL07'))?.output, replay.next(keyOf('fake', 'CAL01'))?.output];

    // ASSERT
    expect(outputs).toEqual(expected);
  });

  it('finds a case by its ID even when a var was a file:// path in the stored row and file text at call time', () => {
    // ARRANGE
    const stored = {
      ...row('fake', 'x', 'CAL08'),
      vars: { ...VARS, rubric: 'file:///old/checkout/graders/llm-judge/a.md' },
    };
    const replay = replayOf(saved(stored));
    const key = { ...keyOf('fake', 'CAL08'), vars: { ...VARS, rubric: 'A pass: the round asks a question.' } };

    // ACT
    const found = replay.next(key);

    // ASSERT
    expect(found?.output).toBe('x');
  });

  it('keeps two providers of one agent apart by label, since they share an id', () => {
    // ARRANGE
    const replay = replayOf(saved(row('sonnet', 'on sonnet', 'CAL01'), row('opus', 'on opus', 'CAL01')));
    const expected = ['on opus', 'on sonnet'];

    // ACT
    const outputs = [replay.next(keyOf('opus', 'CAL01'))?.output, replay.next(keyOf('sonnet', 'CAL01'))?.output];

    // ASSERT
    expect(outputs).toEqual(expected);
  });

  it('carries the stored error of a row whose run failed', () => {
    // ARRANGE
    const failure = 'run failed: exit 1';
    const replay = replayOf(saved({ ...row('fake', 'x', 'CAL01'), error: failure }));

    // ACT
    const stored = replay.next(keyOf('fake', 'CAL01'));

    // ASSERT
    expect(stored?.error).toBe(failure);
  });
});

describe('failure cases', () => {
  it('refuses when there is no run to re-grade', () => {
    // ARRANGE
    const none: string[] = [];

    // ACT
    const pick = () => lastRunName(none);

    // ASSERT
    expect(pick).toThrow(/no run to re-grade/);
  });

  it('answers nothing for a case ID the run never stored', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'x', 'CAL01')));

    // ACT
    const stored = replay.next(keyOf('fake', 'CAL02'));

    // ASSERT
    expect(stored).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('falls back to provider, prompt and vars for rows stored without a case ID', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'x')));
    const other = { ...keyOf('fake', 'CAL01'), vars: { ...VARS, fixture: 'other' } };

    // ACT
    const found = [replay.next(other)?.output, replay.next(keyOf('fake', 'CAL01'))?.output];

    // ASSERT
    expect(found).toEqual([undefined, 'x']);
  });

  it('skips a stored row that carried no prompt or vars, as before', () => {
    // ARRANGE
    const malformed: RunRow = { provider: 'fake', success: true, output: 'x', metadata: {}, graders: [] };
    const replay = replayOf(saved(malformed));

    // ACT
    const found = replay.next(keyOf('fake'));

    // ASSERT
    expect(found).toBeUndefined();
  });
});
