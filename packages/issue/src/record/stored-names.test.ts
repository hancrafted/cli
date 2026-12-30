import { describe, expect, it } from 'vitest';
import { decisionFrom, intentFrom } from './decision-json.pure.ts';

const target = { to: 'done', at: '2026-12-30T10:00:00Z' };

const version = { agent: 'copilot', model: null, effort: null, skillHash: 'skill' };

const intent = (move: object) =>
  JSON.stringify({ id: 'a', time: '2026-12-30T10:00:00Z', ticket: '12', labels: [], move: { ...move, version } });

const decision = (move: object) =>
  JSON.stringify({
    ...{ id: 'a', time: '2026-12-30T10:00:00Z', ticket: '12', kind: 'triaged', write: true, textHash: null },
    ...{ agent: 'copilot', model: null, effort: null, skillHash: 's', configHash: 'c', steps: {}, reasons: [] },
    ...{ refusedConnections: [], leftOutComments: 0, milliseconds: 1 },
    written: { labels: [], move: { ...move, made: true } },
  });

describe('success cases', () => {
  it('reads the guard of a move that a record holds as when', () => {
    // ARRANGE
    const old = { ...target, when: 'solved' };
    // ACT
    const read = [intentFrom(intent(old)), decisionFrom(decision(old))];
    // ASSERT
    expect(read).toMatchObject([
      { move: { ...target, guard: 'solved' } },
      { written: { move: { ...target, guard: 'solved' } } },
    ]);
    expect(JSON.stringify(read)).not.toContain('"when"');
  });
});

describe('failure cases', () => {
  it('refuses a record that holds both words', () => {
    // ARRANGE
    const both = { ...target, when: 'solved', guard: 'solved' };
    // ACT
    const read = intentFrom(intent(both));
    // ASSERT
    expect(read).toContain('unknown key "when"');
  });
});

describe('edge cases', () => {
  it('reads a record without a move as it is', () => {
    // ARRANGE
    const text = JSON.stringify({ id: 'a', time: '2026-12-30T10:00:00Z', ticket: '12', labels: ['bug'] });
    // ACT
    const read = intentFrom(text);
    // ASSERT
    expect(read).toEqual(JSON.parse(text));
  });
});
