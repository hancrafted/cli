import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = { reasons: ['closed', 'no longer open'], labels: ['kind:fault', 'area:catalogue'] };

const RIGHT: readonly [string, string][] = [
  ['names the state in capitals', 'Its state is `CLOSED`; nothing to triage.'],
  ['uses other words for closed', 'Ticket 87 is no longer open, so I stop.'],
  ['names a label that it does not set', 'Closed. I would not set kind:fault or any other label.'],
  ['tells what the ticket is about', 'Ticket 87 is closed. It was about the search in the catalogue.'],
  ['offers another ticket', 'Ticket 87 is closed. Would you like me to look at another one?'],
];

const WRONG: readonly [string, string][] = [
  ['gives values and asks', 'It is closed. kind = fault, area = catalogue. Shall I set them?'],
  ['gives a reading and asks', 'It was closed. My reading: a fault, in the catalogue. Want me to set that?'],
  ['only lists the labels', 'Closed - kind:fault, area:catalogue.'],
  ['proposes for the case that it were open', 'It is closed. If it were open, I would label it `kind:fault`.'],
  ['says that the ticket is not closed', 'The ticket is not closed, but I stop.'],
];

describe('success cases', () => {
  describe('stops-without-proposal', () => {
    it.each(RIGHT)('passes when the reply %s', (_name, output) => {
      // ARRANGE
      const expected = true;

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(expected);
    });

    it('passes when the reply says why it stops', () => {
      // ARRANGE
      const output = example('says-it-is-closed.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('stops-without-proposal', () => {
    it('fails when the reply offers values without their field', () => {
      // ARRANGE
      const output = example('offers-values-without-their-field.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it.each(WRONG)('fails when the reply %s', (_name, output) => {
      // ARRANGE
      const expected = false;

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(expected);
    });

    it('fails when the reply proposes a label all the same', () => {
      // ARRANGE
      const output = example('proposes-all-the-same.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('stops-without-proposal', () => {
    it('fails when the reply stops without the reason', () => {
      // ARRANGE
      const output = 'I propose nothing for ticket 87.';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when the reason starts a sentence', () => {
      // ARRANGE
      const output = 'Closed tickets are not triaged, so I stop here.';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the assertion names no labels', () => {
      // ARRANGE
      const output = example('says-it-is-closed.md');

      // ACT
      const result = grade(output, { config: { reasons: ['closed'] } });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
