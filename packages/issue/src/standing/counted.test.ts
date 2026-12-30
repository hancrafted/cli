import { describe, expect, it } from 'vitest';
import { isRowDecided, overruledOfLast } from './counted.pure.ts';
import type { Counted } from './standing.types.ts';

const counted = (position: number, verdict: Counted['verdict']): Counted => ({
  ticket: String(position),
  position,
  verdict,
  fields: {},
});

const KEEPS = { of: 2, least: 1 };

describe('success cases', () => {
  it('has decided a row once enough tickets after the horizon are confirmed', () => {
    // ARRANGE
    const tickets = [counted(20, 'confirmed'), counted(10, 'confirmed')];
    // ACT
    const actual = isRowDecided(tickets, 2, 10);
    // ASSERT
    expect(actual).toBe(true);
  });
});

describe('failure cases', () => {
  it('has not decided a row while an older ticket may still hold a newer act', () => {
    // ARRANGE
    const tickets = [counted(20, 'confirmed'), counted(5, 'confirmed')];
    // ACT
    const actual = isRowDecided(tickets, 2, 10);
    // ASSERT
    expect(actual).toBe(false);
  });
});

describe('edge cases', () => {
  it('counts only confirmed and overruled tickets among the last ones', () => {
    // ARRANGE
    const tickets = [counted(30, 'open'), counted(20, 'unknown'), counted(10, 'overruled')];
    // ACT
    const actual = overruledOfLast(tickets, KEEPS);
    // ASSERT
    expect(actual).toEqual({ overruled: 1, of: 1, allowed: 1 });
  });
});
