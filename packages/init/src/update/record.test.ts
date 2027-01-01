import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import type { Decision } from './decide.types.ts';
import { digester } from './digest.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Recorded } from './manifest.types.ts';
import type { Locator, Part, Policy } from './part.types.ts';
import { record } from './record.pure.ts';

const digest = digester(memoryPorts().hash);

const SHIPPED = 'shipped\n';
const OLDER = 'older\n';

const locator: Locator = { kind: 'file', path: relPath('ci.yml') };

const part = (policy: Policy, shipped: Part['shipped'] = { text: SHIPPED }): Part => ({
  key: partKey(locator),
  locator,
  policy,
  shipped,
});

const retired = { retired: true } as const;
const wrote = (policy: 'tool' | 'seed', text: string): Recorded => ({ policy, digest: digest(text) });
const kept: Recorded = { policy: 'kept' };

const typed = <T>(rows: readonly T[]): readonly T[] => rows;

describe('success cases', () => {
  describe('record', () => {
    it.each(typed<Decision>([{ do: 'create' }, { do: 'replace' }]))(
      'records the shipped text after $do',
      (decision) => {
        // ARRANGE
        const base = wrote('tool', OLDER);
        // ACT
        const actual = record(part('tool'), decision, { base: base, digest });
        // ASSERT
        expect(actual).toEqual(wrote('tool', SHIPPED));
      },
    );

    it('records the policy of the part', () => {
      // ARRANGE
      const decision: Decision = { do: 'create' };
      // ACT
      const actual = record(part('seed'), decision, { base: undefined, digest });
      // ASSERT
      expect(actual).toEqual(wrote('seed', SHIPPED));
    });

    it('adopts the shipped text when the current text already equals it', () => {
      // ARRANGE
      const decision: Decision = { do: 'none' };
      // ACT
      const actual = record(part('tool'), decision, { base: undefined, digest });
      // ASSERT
      expect(actual).toEqual(wrote('tool', SHIPPED));
    });

    it('re-attaches a kept part as a tool part after a named write', () => {
      // ARRANGE
      const decision: Decision = { do: 'replace' };
      // ACT
      const actual = record(part('tool'), decision, { base: kept, digest });
      // ASSERT
      expect(actual).toEqual(wrote('tool', SHIPPED));
    });

    it.each(typed<Decision>([{ do: 'delete' }, { do: 'none' }]))(
      'drops the record of a retired part after $do',
      (decision) => {
        // ARRANGE
        const base = wrote('tool', OLDER);
        // ACT
        const actual = record(part('tool', retired), decision, { base: base, digest });
        // ASSERT
        expect(actual).toBeUndefined();
      },
    );

    it('drops the record of a retired seed that is left in place', () => {
      // ARRANGE
      const decision: Decision = { do: 'leave' };
      // ACT
      const actual = record(part('seed', retired), decision, { base: wrote('seed', OLDER), digest });
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});

describe('failure cases', () => {
  describe('record keeps only text the tool wrote', () => {
    it.each(
      typed<Decision>([
        { do: 'conflict', why: 'edited' },
        { do: 'conflict', why: 'deleted' },
        { do: 'conflict', why: 'unknown' },
      ]),
    )('keeps the old record after a refused conflict (%j)', (decision) => {
      // ARRANGE
      const base = wrote('tool', OLDER);
      // ACT
      const actual = record(part('tool'), decision, { base: base, digest });
      // ASSERT
      expect(actual).toEqual(base);
    });

    it('records nothing for a refused conflict that had no base', () => {
      // ARRANGE
      const decision: Decision = { do: 'conflict', why: 'unknown' };
      // ACT
      const actual = record(part('tool'), decision, { base: undefined, digest });
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('keeps the old record after an offer', () => {
      // ARRANGE
      const base = wrote('seed', OLDER);
      // ACT
      const actual = record(part('seed'), { do: 'offer' }, { base: base, digest });
      // ASSERT
      expect(actual).toEqual(base);
    });

    it('keeps the old record of a seed the user edited', () => {
      // ARRANGE
      const base = wrote('seed', OLDER);
      // ACT
      const actual = record(part('seed'), { do: 'leave' }, { base: base, digest });
      // ASSERT
      expect(actual).toEqual(base);
    });

    it('keeps the kept record', () => {
      // ARRANGE
      const decision: Decision = { do: 'leave' };
      // ACT
      const actual = record(part('tool'), decision, { base: kept, digest });
      // ASSERT
      expect(actual).toEqual(kept);
    });

    it('keeps the old record of a retired tool part that is refused', () => {
      // ARRANGE
      const base = wrote('tool', OLDER);
      const decision: Decision = { do: 'conflict', why: 'edited' };
      // ACT
      const actual = record(part('tool', retired), decision, { base: base, digest });
      // ASSERT
      expect(actual).toEqual(base);
    });
  });
});

describe('edge cases', () => {
  describe('record', () => {
    it("records a union entry the tool adds, so a later removal reads as the user's", () => {
      // ARRANGE
      const decision: Decision = { do: 'create' };
      // ACT
      const actual = record(part('union'), decision, { base: undefined, digest });
      // ASSERT
      expect(actual).toEqual({ policy: 'union', digest: digest(SHIPPED) });
    });

    it('records a union entry present with other text and no record, as init records one it adds', () => {
      // ARRANGE
      const decision: Decision = { do: 'leave' };
      // ACT
      const actual = record(part('union'), decision, { base: undefined, digest });
      // ASSERT
      expect(actual).toEqual({ policy: 'union', digest: digest(SHIPPED) });
    });

    it('keeps the record of a union entry the user removed', () => {
      // ARRANGE
      const base: Recorded = { policy: 'union', digest: digest('shipped') };
      // ACT
      const actual = record(part('union'), { do: 'leave' }, { base, digest });
      // ASSERT
      expect(actual).toEqual(base);
    });

    it('drops the record of a union entry the binary no longer ships', () => {
      // ARRANGE
      const base: Recorded = { policy: 'union', digest: digest('shipped') };
      // ACT
      const actual = record(part('union', { retired: true }), { do: 'leave' }, { base, digest });
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('keeps a kept record when the current text already equals the shipped text', () => {
      // ARRANGE
      const decision: Decision = { do: 'none' };
      // ACT
      const actual = record(part('tool'), decision, { base: kept, digest });
      // ASSERT
      expect(actual).toEqual(kept);
    });

    it('records the same digest for CRLF shipped text', () => {
      // ARRANGE
      const crlf = part('tool', { text: 'a\r\nb\r\n' });
      // ACT
      const actual = record(crlf, { do: 'create' }, { base: undefined, digest });
      // ASSERT
      expect(actual).toEqual(wrote('tool', 'a\nb\n'));
    });
  });
});
