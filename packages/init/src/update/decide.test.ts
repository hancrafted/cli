import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { decide } from './decide.pure.ts';
import type { Decision, Force } from './decide.types.ts';
import { digester } from './digest.pure.ts';
import { relPath } from './locator.pure.ts';
import { partKey } from './locator.pure.ts';
import type { Recorded } from './manifest.types.ts';
import type { Locator, Part, Policy } from './part.types.ts';

const digest = digester(memoryPorts().hash);

const SHIPPED = 'shipped\n';
const OLDER = 'older template\n';
const EDITED = 'edited by the user\n';

const locator: Locator = { kind: 'file', path: relPath('ci.yml') };

const part = (policy: Policy, shipped: Part['shipped'] = { text: SHIPPED }): Part => ({
  key: partKey(locator),
  locator,
  policy,
  shipped,
});

const retired = { retired: true } as const;

const wrote = (policy: 'tool' | 'seed' | 'union', text: string): Recorded => ({ policy, digest: digest(text) });
const kept: Recorded = { policy: 'kept' };

const NONE: Decision = { do: 'none' };
const CREATE: Decision = { do: 'create' };
const REPLACE: Decision = { do: 'replace' };
const DELETE: Decision = { do: 'delete' };
const LEAVE: Decision = { do: 'leave' };
const OFFER: Decision = { do: 'offer' };
const conflict = (why: 'edited' | 'deleted' | 'unknown'): Decision => ({ do: 'conflict', why });

interface Row {
  readonly name: string;
  readonly part: Part;
  readonly current: string | undefined;
  readonly base: Recorded | undefined;
  readonly plain: Decision;
  readonly forced: Decision;
}

const rows: readonly Row[] = [
  {
    name: 'tool, current equals shipped, no base',
    part: part('tool'),
    current: SHIPPED,
    base: undefined,
    plain: NONE,
    forced: NONE,
  },
  {
    name: 'tool, current equals shipped, base is older',
    part: part('tool'),
    current: SHIPPED,
    base: wrote('tool', OLDER),
    plain: NONE,
    forced: NONE,
  },
  {
    name: 'seed, current equals shipped',
    part: part('seed'),
    current: SHIPPED,
    base: wrote('seed', OLDER),
    plain: NONE,
    forced: NONE,
  },
  {
    name: 'union, current equals shipped',
    part: part('union'),
    current: SHIPPED,
    base: undefined,
    plain: NONE,
    forced: NONE,
  },
  { name: 'kept, current equals shipped', part: part('tool'), current: SHIPPED, base: kept, plain: NONE, forced: NONE },
  {
    name: 'tool, current is shipped with CRLF endings',
    part: part('tool', { text: 'a\nb\n' }),
    current: 'a\r\nb\r\n',
    base: wrote('tool', 'a\nb\n'),
    plain: NONE,
    forced: NONE,
  },
  {
    name: 'tool, missing, no base',
    part: part('tool'),
    current: undefined,
    base: undefined,
    plain: CREATE,
    forced: CREATE,
  },
  {
    name: 'tool, missing, base recorded',
    part: part('tool'),
    current: undefined,
    base: wrote('tool', OLDER),
    plain: conflict('deleted'),
    forced: CREATE,
  },
  {
    name: 'seed, missing, no base',
    part: part('seed'),
    current: undefined,
    base: undefined,
    plain: CREATE,
    forced: CREATE,
  },
  {
    name: 'seed, missing, base recorded',
    part: part('seed'),
    current: undefined,
    base: wrote('seed', OLDER),
    plain: LEAVE,
    forced: LEAVE,
  },
  {
    name: 'tool, differs, current is the base',
    part: part('tool'),
    current: OLDER,
    base: wrote('tool', OLDER),
    plain: REPLACE,
    forced: REPLACE,
  },
  {
    name: 'tool, differs, current is the base with CRLF endings',
    part: part('tool'),
    current: 'older\r\ntemplate\r\n',
    base: wrote('tool', 'older\ntemplate\n'),
    plain: REPLACE,
    forced: REPLACE,
  },
  {
    name: 'tool, differs, current is not the base',
    part: part('tool'),
    current: EDITED,
    base: wrote('tool', OLDER),
    plain: conflict('edited'),
    forced: REPLACE,
  },
  {
    name: 'tool, differs, no base',
    part: part('tool'),
    current: EDITED,
    base: undefined,
    plain: conflict('unknown'),
    forced: REPLACE,
  },
  {
    name: 'seed, differs, current is the base',
    part: part('seed'),
    current: OLDER,
    base: wrote('seed', OLDER),
    plain: OFFER,
    forced: REPLACE,
  },
  {
    name: 'seed, differs, current is not the base',
    part: part('seed'),
    current: EDITED,
    base: wrote('seed', OLDER),
    plain: LEAVE,
    forced: LEAVE,
  },
  { name: 'seed, differs, no base', part: part('seed'), current: EDITED, base: undefined, plain: LEAVE, forced: LEAVE },
  { name: 'tool, kept, differs', part: part('tool'), current: EDITED, base: kept, plain: LEAVE, forced: LEAVE },
  { name: 'tool, kept, missing', part: part('tool'), current: undefined, base: kept, plain: LEAVE, forced: LEAVE },
  {
    name: 'retired tool, current is the base',
    part: part('tool', retired),
    current: OLDER,
    base: wrote('tool', OLDER),
    plain: DELETE,
    forced: DELETE,
  },
  {
    name: 'retired tool, current is not the base',
    part: part('tool', retired),
    current: EDITED,
    base: wrote('tool', OLDER),
    plain: conflict('edited'),
    forced: DELETE,
  },
  {
    name: 'retired tool, no base',
    part: part('tool', retired),
    current: EDITED,
    base: undefined,
    plain: conflict('unknown'),
    forced: DELETE,
  },
  {
    name: 'retired tool, already gone',
    part: part('tool', retired),
    current: undefined,
    base: wrote('tool', OLDER),
    plain: NONE,
    forced: NONE,
  },
  {
    name: 'retired seed, current is the base',
    part: part('seed', retired),
    current: OLDER,
    base: wrote('seed', OLDER),
    plain: LEAVE,
    forced: LEAVE,
  },
  {
    name: 'retired seed, edited',
    part: part('seed', retired),
    current: EDITED,
    base: wrote('seed', OLDER),
    plain: LEAVE,
    forced: LEAVE,
  },
  { name: 'retired kept tool', part: part('tool', retired), current: OLDER, base: kept, plain: LEAVE, forced: LEAVE },
  {
    name: 'union, line or item missing',
    part: part('union'),
    current: undefined,
    base: undefined,
    plain: CREATE,
    forced: CREATE,
  },
  { name: 'union, differs', part: part('union'), current: EDITED, base: undefined, plain: LEAVE, forced: LEAVE },
  { name: 'retired union', part: part('union', retired), current: OLDER, base: undefined, plain: LEAVE, forced: LEAVE },
];

const typed = <T>(rows: readonly T[]): readonly T[] => rows;

describe('success cases', () => {
  describe('decide without --force', () => {
    it.each(rows)('$name', ({ part: subject, current, base, plain }) => {
      // ARRANGE
      const force: Force = 'off';
      // ACT
      const actual = decide(subject, { current: current, base: base, force: force, digest });
      // ASSERT
      expect(actual).toEqual(plain);
    });
  });

  describe('decide with a bare --force', () => {
    it.each(rows)('$name', ({ part: subject, current, base, forced }) => {
      // ARRANGE
      const force: Force = 'all';
      // ACT
      const actual = decide(subject, { current: current, base: base, force: force, digest });
      // ASSERT
      expect(actual).toEqual(forced);
    });
  });

  describe('decide with --force naming the path', () => {
    it.each(rows.filter((row) => row.base?.policy !== 'kept'))('$name', ({ part: subject, current, base, forced }) => {
      // ARRANGE
      const force: Force = 'named';
      // ACT
      const actual = decide(subject, { current: current, base: base, force: force, digest });
      // ASSERT
      expect(actual).toEqual(forced);
    });
  });
});

describe('failure cases', () => {
  describe('a kept part', () => {
    it('is never written by a bare --force', () => {
      // ARRANGE
      const force: Force = 'all';
      // ACT
      const actual = decide(part('tool'), { current: EDITED, base: kept, force: force, digest });
      // ASSERT
      expect(actual).toEqual(LEAVE);
    });

    it('is written back when --force names its path', () => {
      // ARRANGE
      const force: Force = 'named';
      // ACT
      const actual = decide(part('tool'), { current: EDITED, base: kept, force: force, digest });
      // ASSERT
      expect(actual).toEqual(REPLACE);
    });

    it('is created when --force names its path and the file is gone', () => {
      // ARRANGE
      const force: Force = 'named';
      // ACT
      const actual = decide(part('tool'), { current: undefined, base: kept, force: force, digest });
      // ASSERT
      expect(actual).toEqual(CREATE);
    });
  });

  describe('a union entry the user removed', () => {
    it.each(typed<Force>(['off', 'all']))('is left out under force %s', (force) => {
      // ARRANGE
      const base = wrote('union', SHIPPED);
      // ACT
      const actual = decide(part('union'), { current: undefined, base: base, force: force, digest });
      // ASSERT
      expect(actual).toEqual(LEAVE);
    });

    it('is added back when --force names its path', () => {
      // ARRANGE
      const base = wrote('union', SHIPPED);
      // ACT
      const actual = decide(part('union'), { current: undefined, base: base, force: 'named', digest });
      // ASSERT
      expect(actual).toEqual(CREATE);
    });
  });

  describe('a seed the user edited', () => {
    it.each(typed<Force>(['off', 'all', 'named']))('is never written under force %s', (force) => {
      // ARRANGE
      const base = wrote('seed', OLDER);
      // ACT
      const actual = decide(part('seed'), { current: EDITED, base: base, force: force, digest });
      // ASSERT
      expect(actual).toEqual(LEAVE);
    });
  });

  describe('a retired tool part the user edited', () => {
    it('is not deleted without --force', () => {
      // ARRANGE
      const base = wrote('tool', OLDER);
      // ACT
      const actual = decide(part('tool', retired), { current: EDITED, base: base, force: 'off', digest });
      // ASSERT
      expect(actual).toEqual(conflict('edited'));
    });
  });
});

describe('edge cases', () => {
  describe('decide', () => {
    it('does not mutate the part', () => {
      // ARRANGE
      const subject = part('tool');
      const before = JSON.stringify(subject);
      // ACT
      decide(subject, { current: EDITED, base: wrote('tool', OLDER), force: 'off', digest });
      // ASSERT
      expect(JSON.stringify(subject)).toBe(before);
    });

    it('treats an empty current text as present, not missing', () => {
      // ARRANGE
      const base = wrote('tool', '');
      // ACT
      const actual = decide(part('tool'), { current: '', base: base, force: 'off', digest });
      // ASSERT
      expect(actual).toEqual(REPLACE);
    });

    it('treats a shipped empty text as a real text', () => {
      // ARRANGE
      const empty = part('tool', { text: '' });
      // ACT
      const actual = decide(empty, { current: '', base: undefined, force: 'off', digest });
      // ASSERT
      expect(actual).toEqual(NONE);
    });
  });
});
