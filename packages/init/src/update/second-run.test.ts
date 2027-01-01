import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { decide } from './decide.pure.ts';
import type { Decision } from './decide.types.ts';
import { digester } from './digest.pure.ts';
import { extract } from './extract.pure.ts';
import { inject } from './inject.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Recorded } from './manifest.types.ts';
import { nestParts } from './overlap.pure.ts';
import type { Locator, Part, Policy } from './part.types.ts';
import { record } from './record.pure.ts';

const digest = digester(memoryPorts().hash);

const WRITES: ReadonlySet<Decision['do']> = new Set(['create', 'replace']);

const NONE: Decision = { do: 'none' };
const REPLACE: Decision = { do: 'replace' };
const LEAVE: Decision = { do: 'leave' };

const part = (locator: Locator, policy: Policy, text: string): Part => ({
  key: partKey(locator),
  locator,
  policy,
  shipped: { text },
});

const shippedText = (shipped: Part): string => ('text' in shipped.shipped ? shipped.shipped.text : '');

type Files = Readonly<Record<string, string | undefined>>;
type Bases = Readonly<Record<string, Recorded | undefined>>;

interface Run {
  readonly files: Files;
  readonly bases: Bases;
  readonly decisions: Readonly<Record<string, Decision['do']>>;
}

const fileOf = (shipped: Part): string => ('path' in shipped.locator ? shipped.locator.path : 'skills-lock.json');

function run(parts: readonly Part[], files: Files, bases: Bases): Run {
  const written: Record<string, string | undefined> = { ...files };
  const recorded: Record<string, Recorded | undefined> = {};
  const decisions: Record<string, Decision['do']> = {};
  for (const shipped of parts) {
    const path = fileOf(shipped);
    const base = bases[shipped.key];
    const decision = decide(shipped, { current: extract(shipped.locator, written[path]), base, force: 'off', digest });
    if (WRITES.has(decision.do)) written[path] = inject(shipped.locator, written[path], shippedText(shipped));
    recorded[shipped.key] = record(shipped, decision, { base, digest });
    decisions[shipped.key] = decision.do;
  }
  return { files: written, bases: recorded, decisions };
}

const CONFIG = relPath('harness.config.json');

const seedConfig = (version: string, baseBranch = 'main'): string =>
  `{\n  "baseBranch": "${baseBranch}",\n  "sourceGlobs": ["src/**/*.ts"],\n  "hancraftedVersion": "${version}"\n}\n`;

const configParts = (version: string): Part[] =>
  nestParts([
    part({ kind: 'file', path: CONFIG }, 'seed', seedConfig(version)),
    part({ kind: 'json', path: CONFIG, pointer: '/hancraftedVersion' }, 'tool', `"${version}"`),
  ]);

const keyOf = (locator: Locator): string => partKey(locator);

describe('success cases', () => {
  describe('a second run of the same binary', () => {
    it.each([
      [
        'a husky block body that ends in a newline',
        { kind: 'block', path: relPath('.husky/pre-push'), name: 'checks', comment: 'hash' },
        ['npx tsc --noEmit\n', undefined],
      ],
      [
        'a two-space JSON value',
        { kind: 'json', path: relPath('package.json'), pointer: '/engines' },
        ['{\n  "node": ">=24"\n}', '{}\n'],
      ],
      ['a line with a trailing space', { kind: 'line', path: relPath('.gitignore'), line: 'dist ' }, ['dist ', 'a\n']],
      ['a skill entry in two-space JSON', { kind: 'skill', name: 'drive' }, ['{\n  "source": "a/b"\n}', undefined]],
    ] as const)('decides none for %s it wrote itself', (_name, locator, [text, before]) => {
      // ARRANGE
      const parts = [part(locator, 'tool', text)];
      const first = run(parts, { [fileOf(parts[0])]: before }, {});
      // ACT
      const second = run(parts, first.files, first.bases);
      // ASSERT
      expect(second.decisions[keyOf(locator)]).toBe(NONE.do);
    });
  });

  describe('the next binary', () => {
    it('replaces a husky block it wrote when the body changes', () => {
      // ARRANGE
      const hook: Locator = { kind: 'block', path: relPath('.husky/pre-push'), name: 'checks', comment: 'hash' };
      const older = run([part(hook, 'tool', 'npx tsc --noEmit\n')], {}, {});
      // ACT
      const newer = run([part(hook, 'tool', 'npm run verify:push\n')], older.files, older.bases);
      // ASSERT
      expect(newer.decisions[keyOf(hook)]).toBe(REPLACE.do);
    });
  });

  describe('a seed file that holds a tool part', () => {
    it('reads the untouched seed as ours after the tool part moves on', () => {
      // ARRANGE
      const older = run(configParts('0.2.0'), {}, {});
      // ACT
      const newer = run(configParts('0.3.0'), older.files, older.bases);
      // ASSERT
      expect(newer.decisions).toEqual({
        [keyOf({ kind: 'file', path: CONFIG })]: NONE.do,
        [keyOf({ kind: 'json', path: CONFIG, pointer: '/hancraftedVersion' })]: REPLACE.do,
      });
      expect(newer.files[CONFIG]).toBe(seedConfig('0.3.0'));
    });

    it('writes nothing on the run after the tool part moved on', () => {
      // ARRANGE
      const older = run(configParts('0.2.0'), {}, {});
      const newer = run(configParts('0.3.0'), older.files, older.bases);
      // ACT
      const again = run(configParts('0.3.0'), newer.files, newer.bases);
      // ASSERT
      expect(Object.values(again.decisions)).toEqual([NONE.do, NONE.do]);
      expect(again.bases).toEqual(newer.bases);
    });
  });
});

describe('failure cases', () => {
  describe('a seed file that holds a tool part', () => {
    it('leaves a seed the user edited and still moves the tool part on', () => {
      // ARRANGE
      const older = run(configParts('0.2.0'), {}, {});
      const edited = { [CONFIG]: seedConfig('0.2.0', 'trunk') };
      // ACT
      const newer = run(configParts('0.3.0'), edited, older.bases);
      // ASSERT
      expect(newer.decisions[keyOf({ kind: 'file', path: CONFIG })]).toBe(LEAVE.do);
      expect(newer.files[CONFIG]).toBe(seedConfig('0.3.0', 'trunk'));
    });
  });
});

describe('edge cases', () => {
  describe('a seed file that holds a tool part', () => {
    it('reads a seed whose JSON the user broke as theirs instead of throwing', () => {
      // ARRANGE
      const older = run(configParts('0.2.0'), {}, {});
      const broken = { [CONFIG]: '{ "baseBranch": ' };
      const seedKey = keyOf({ kind: 'file', path: CONFIG });
      // ACT
      const newer = run(configParts('0.2.0').slice(0, 1), broken, older.bases);
      // ASSERT
      expect(newer.decisions[seedKey]).toBe(LEAVE.do);
    });
  });
});
