import { describe, expect, it } from 'vitest';
import { raceForTheWholePool } from './support/race.ts';

describe('success cases', () => {
  it('gives the whole pool to one of eight processes at a time while all of them ask at once', async () => {
    // ARRANGE
    const race = { processes: 8, grants: 4 };
    const everyGrantAlone = { codes: Array(8).fill(0), events: Array(32).fill('alone') };

    // ACT
    const outcome = await raceForTheWholePool(race);

    // ASSERT
    expect(outcome).toEqual(everyGrantAlone);
  });
});
