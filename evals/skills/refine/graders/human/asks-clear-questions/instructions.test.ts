import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseQuestions } from '../../lib/round.pure.ts';

const folder = import.meta.dirname;
const skill = path.join(folder, '../../..');
const SHARED_PART = '../../../../../harness/human-rating.md';
const SECTIONS = ['## Look at', '## A pass', '## A fail', '## Record it'];

const instructions = readFileSync(path.join(folder, 'instructions.md'), 'utf8');
const example = (name: string): string => readFileSync(path.join(folder, 'examples', name), 'utf8');
const caseIds = (text: string): string[] =>
  [...text.matchAll(/^- \*\*([A-Z]{2,4}\d{2})\*\*/gm)].map((match) => match[1] ?? '');
const knownIds = (): string[] =>
  (
    JSON.parse(readFileSync(path.join(skill, 'cases/calibration/calibration.json'), 'utf8')) as {
      metadata: { id: string };
    }[]
  ).map(({ metadata }) => metadata.id);

describe('success cases', () => {
  describe('asks-clear-questions', () => {
    it('passes when the instructions give the four sections a reviewer works through', () => {
      // ARRANGE
      const sections = SECTIONS;

      // ACT
      const missing = sections.filter((section) => !instructions.includes(section));

      // ASSERT
      expect(missing).toEqual([]);
    });

    it('passes when the instructions point at the shared part, which exists', () => {
      // ARRANGE
      const link = `](${SHARED_PART})`;

      // ACT
      const linked = instructions.includes(link);

      // ASSERT
      expect(linked).toBe(true);
      expect(() => readFileSync(path.join(folder, SHARED_PART), 'utf8')).not.toThrow();
    });

    it('passes when each case it applies to exists in the calibration suite', () => {
      // ARRANGE
      const known = knownIds();

      // ACT
      const unknown = caseIds(instructions).filter((id) => !known.includes(id));

      // ASSERT
      expect(caseIds(instructions).length).toBeGreaterThan(0);
      expect(unknown).toEqual([]);
    });

    it('passes when the example a reviewer rates Pass puts every question with its options', () => {
      // ARRANGE
      const output = example('asks-questions-with-options.md');

      // ACT
      const questions = parseQuestions(output);

      // ASSERT
      expect(questions.map((question) => question.id)).toEqual(['C1', 'C2']);
      expect(questions.every((question) => /^1\./m.test(question.body))).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-clear-questions', () => {
    it('fails when a question carries no options to answer from', () => {
      // ARRANGE
      const output = example('asks-two-questions-in-one.md');

      // ACT
      const [question] = parseQuestions(output);

      // ASSERT
      expect(question?.body).not.toMatch(/^1\./m);
    });
  });
});

describe('edge cases', () => {
  describe('asks-clear-questions', () => {
    it('passes when a missing section is the only thing the section check reports', () => {
      // ARRANGE
      const trimmed = instructions.replace('## A fail', '');

      // ACT
      const missing = SECTIONS.filter((section) => !trimmed.includes(section));

      // ASSERT
      expect(missing).toEqual(['## A fail']);
    });
  });
});
