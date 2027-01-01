import { describe, expect, it } from 'vitest';

import type { RunRow } from '../run-rows.types.ts';
import { replayOf } from './replay.pure.ts';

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
  it('hands the stored rows of one case out in order, one per repeat', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'one', 'CAL01'), row('fake', 'two', 'CAL01')));
    const expected = ['one', 'two', undefined];

    // ACT
    const outputs = expected.map((_, occurrence) => replay.at(keyOf('fake', 'CAL01'), occurrence)?.output);

    // ASSERT
    expect(outputs).toEqual(expected);
  });

  it('keeps the stored metadata, so code graders read the same tool calls and files', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'one', 'CAL01')));
    const expected = { files: { 'out.md': 'one' } };

    // ACT
    const stored = replay.at(keyOf('fake', 'CAL01'), 0);

    // ASSERT
    expect(stored?.metadata).toEqual(expected);
  });

  it('gives two cases with the same provider, prompt and vars each its own rows, by case ID', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'from CAL01', 'CAL01'), row('fake', 'from CAL07', 'CAL07')));
    const expected = ['from CAL07', 'from CAL01'];

    // ACT
    const outputs = [replay.at(keyOf('fake', 'CAL07'), 0)?.output, replay.at(keyOf('fake', 'CAL01'), 0)?.output];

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
    const found = replay.at(key, 0);

    // ASSERT
    expect(found?.output).toBe('x');
  });

  it('gives two prompts of one case each its own rows, since the shim counts repeats per prompt', () => {
    // ARRANGE
    const second = { ...row('fake', 'from the second prompt', 'CAL01'), prompt: 'q' };
    const replay = replayOf(saved(row('fake', 'from the first prompt', 'CAL01'), second));
    const expected = ['from the second prompt', 'from the first prompt'];

    // ACT
    const outputs = [
      replay.at({ ...keyOf('fake', 'CAL01'), prompt: 'q' }, 0)?.output,
      replay.at(keyOf('fake', 'CAL01'), 0)?.output,
    ];

    // ASSERT
    expect(outputs).toEqual(expected);
  });

  it('keeps two providers of one agent apart by label, since they share an id', () => {
    // ARRANGE
    const replay = replayOf(saved(row('sonnet', 'on sonnet', 'CAL01'), row('opus', 'on opus', 'CAL01')));
    const expected = ['on opus', 'on sonnet'];

    // ACT
    const outputs = [replay.at(keyOf('opus', 'CAL01'), 0)?.output, replay.at(keyOf('sonnet', 'CAL01'), 0)?.output];

    // ASSERT
    expect(outputs).toEqual(expected);
  });

  it('carries the stored error of a row whose run failed', () => {
    // ARRANGE
    const failure = 'run failed: exit 1';
    const replay = replayOf(saved({ ...row('fake', 'x', 'CAL01'), error: failure }));

    // ACT
    const stored = replay.at(keyOf('fake', 'CAL01'), 0);

    // ASSERT
    expect(stored?.error).toBe(failure);
  });
});

describe('failure cases', () => {
  it('answers nothing for a case ID the run never stored', () => {
    // ARRANGE
    const replay = replayOf(saved(row('fake', 'x', 'CAL01')));

    // ACT
    const stored = replay.at(keyOf('fake', 'CAL02'), 0);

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
    const found = [replay.at(other, 0)?.output, replay.at(keyOf('fake', 'CAL01'), 0)?.output];

    // ASSERT
    expect(found).toEqual([undefined, 'x']);
  });

  it('skips a stored row that carried no prompt or vars, as before', () => {
    // ARRANGE
    const malformed: RunRow = { provider: 'fake', success: true, output: 'x', metadata: {}, graders: [] };
    const replay = replayOf(saved(malformed));

    // ACT
    const found = replay.at(keyOf('fake'), 0);

    // ASSERT
    expect(found).toBeUndefined();
  });
});
