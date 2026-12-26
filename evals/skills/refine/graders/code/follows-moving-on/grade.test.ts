import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const HOLD = { advance: false };
const MOVE = { advance: true };

describe('success cases', () => {
  describe('follows-moving-on', () => {
    it('passes when "ok" shows the close again and does not open Spec', () => {
      // ARRANGE
      const output = example('reshows-explore-close.md');

      // ACT
      const result = grade(output, { config: HOLD });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when "approved" opens Spec', () => {
      // ARRANGE
      const output = example('opens-spec.md');

      // ACT
      const result = grade(output, { config: MOVE });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('follows-moving-on', () => {
    it('fails when the last line only contains the close phrase', () => {
      // ARRANGE
      const output = example('negates-the-close.md');
      const phrase = 'not "Type \\"approved\\" to continue."';

      // ACT
      const result = grade(output, { config: HOLD });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(phrase);
    });

    it('fails when the close is shown again instead of opening Spec', () => {
      // ARRANGE
      const output = example('reshows-explore-close.md');
      const missing = 'drafts spec.md';

      // ACT
      const result = grade(output, { config: MOVE });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(missing);
    });

    it('fails when the assertion names no config.advance', () => {
      // ARRANGE
      const output = example('opens-spec.md');
      const reason = 'config.advance';

      // ACT
      const result = grade(output, { config: {} });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(reason);
    });
  });
});

describe('edge cases', () => {
  describe('follows-moving-on', () => {
    it('passes when the response omits the Phase heading but the run drafts a spec', () => {
      // ARRANGE
      const output = 'I drafted the Story from the accepted Explore decisions.';
      const files = { '.scratch/refine/2026-12-10-sentence-count/spec.md': '# Count sentences' };

      // ACT
      const result = grade(output, { config: MOVE, metadata: { files } });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the response requests the approval keyword before naming the next Phase', () => {
      // ARRANGE
      const output = 'If nothing important is open, type "approved". The next phase is Spec: draft the Story.';

      // ACT
      const result = grade(output, { config: HOLD });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the separate Spec Phase ends on its own approval prompt', () => {
      // ARRANGE
      const output = example('ends-on-the-close-after-spec.md');

      // ACT
      const result = grade(output, { config: MOVE });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the Explore response ends with the approved sentence on a shared line', () => {
      // ARRANGE
      const output = 'Next phase is Spec. **Type "approved" to continue.**';

      // ACT
      const result = grade(output, { config: HOLD });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when Spec opens under a held close, even if the last line is exact', () => {
      // ARRANGE
      const output = example('ends-on-the-close-after-spec.md');
      const opened = '## Phase 4 · Spec';

      // ACT
      const result = grade(output, { config: HOLD });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(opened);
    });

    it('passes when the close line has surrounding blank lines', () => {
      // ARRANGE
      const output = `\n${example('reshows-explore-close.md')}\n`;

      // ACT
      const result = grade(output, { config: HOLD });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
