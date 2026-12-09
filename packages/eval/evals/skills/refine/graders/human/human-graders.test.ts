import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const graders = import.meta.dirname;
const skill = path.join(graders, '../..');
const SHARED_PART = '../../../../harness/graders/human/viewer-rating.md';
const SECTIONS = ['## Look at', '## A pass', '## A fail', '## Record it'];

const instructions = readdirSync(graders).filter((name) => name.endsWith('.md'));
const read = (name: string): string => readFileSync(path.join(graders, name), 'utf8');
const caseLetters = (text: string): string[] =>
  [...text.matchAll(/^- \*\*([a-z])\*\*/gm)].map((match) => match[1] ?? '');
const knownLetters = (): string[] =>
  (JSON.parse(readFileSync(path.join(skill, 'cases/calibration.json'), 'utf8')) as { description: string }[]).map(
    ({ description }) => description.slice(0, 1),
  );

describe('refine human graders (AC-5, human)', () => {
  describe('success cases', () => {
    it('holds at least one instruction file', () => {
      // ASSERT
      expect(instructions.length).toBeGreaterThan(0);
    });

    it('gives every file the four sections a reviewer works through', () => {
      // ACT
      const missing = instructions.flatMap((name) =>
        SECTIONS.filter((section) => !read(name).includes(section)).map((section) => `${name}: ${section}`),
      );

      // ASSERT
      expect(missing).toEqual([]);
    });

    it('points every file at the shared part', () => {
      // ACT
      const unlinked = instructions.filter((name) => !read(name).includes(`](${SHARED_PART})`));

      // ASSERT
      expect(unlinked).toEqual([]);
    });

    it('lists the cases it applies to, each a case that exists in the calibration suite', () => {
      // ACT
      const unknown = instructions.flatMap((name) => {
        const letters = caseLetters(read(name));
        return letters.length === 0 ? [`${name}: no case`] : letters.filter((l) => !knownLetters().includes(l));
      });

      // ASSERT
      expect(unknown).toEqual([]);
    });
  });
});
