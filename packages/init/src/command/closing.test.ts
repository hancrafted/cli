import { describe, expect, it } from 'vitest';

import type { Answers } from '../plan/plan.types.ts';
import { closingNotes } from './closing.pure.ts';

const NPX_ARCHGATE = 'Run `npx archgate plugin install` to enable the archgate Claude plugin.';

describe('success cases', () => {
  describe('closingNotes', () => {
    it('tells the archgate plugin step and the PATH requirement of the full harness', () => {
      // ARRANGE
      const answers: Answers = { integrations: ['archgate', 'verify', 'husky'] };
      // ACT
      const notes = closingNotes(answers);
      // ASSERT
      expect(notes[0]).toBe(NPX_ARCHGATE);
      expect(notes[1]).toContain('run `hancrafted` from your PATH');
      expect(notes[1]).toContain('command -v hancrafted');
      expect(notes[1]).toContain('where hancrafted');
    });
  });
});

describe('failure cases', () => {
  describe('closingNotes', () => {
    it('adds no archgate step when archgate is not selected', () => {
      // ARRANGE
      const answers: Answers = { integrations: ['verify'] };
      // ACT
      const notes = closingNotes(answers);
      // ASSERT
      expect(notes.some((note) => note.includes('archgate'))).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('closingNotes', () => {
    it.each([['verify'], ['mutation'], ['markdown-harness']] as const)(
      'asks for hancrafted on PATH when %s is selected, because its script runs the binary',
      (id) => {
        // ARRANGE
        const answers: Answers = { integrations: [id] };
        // ACT
        const notes = closingNotes(answers);
        // ASSERT
        expect(notes.some((note) => note.includes('command -v hancrafted'))).toBe(true);
      },
    );

    it('asks for nothing when no selected integration runs the binary', () => {
      // ARRANGE
      const answers: Answers = { integrations: ['oxlint', 'husky', 'github-ci'] };
      // ACT
      const notes = closingNotes(answers);
      // ASSERT
      expect(notes).toEqual([]);
    });
  });
});
