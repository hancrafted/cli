import { describe, expect, it } from 'vitest';

import { buildPlan } from '../plan/build-plan.pure.ts';
import type { Action, JsonObject, JsonValue, PlanInput } from '../plan/plan.types.ts';
import { GREENFIELD } from '../testing.ts';
import { canonical } from './canonical.pure.ts';
import { extract } from './extract.pure.ts';
import { inject } from './inject.pure.ts';
import { relPath } from './locator.pure.ts';
import type { TextLocator } from './part.types.ts';

interface Shipped {
  readonly locator: TextLocator;
  readonly text: string;
}

const LOCK = { version: 1, skills: { drive: { source: 'a/b', sourceType: 'github', computedHash: 'x' } } };

const input: PlanInput = {
  answers: { integrations: ['husky', 'verify', 'skills', 'claude-settings'] },
  facts: GREENFIELD,
  version: '0.2.0',
  npmPlaceholders: {},
  bundle: {
    adrSyncRecords: { paths: [], domains: [] },
    packs: {
      optional: [],
      selected: [],
      adrs: [],
      desired: {
        files: [],
        seeds: [],
        domains: {},
        links: [],
        retire: { stems: [], rules: [] },
        unscopedLinks: [],
        droppedDomains: [],
      },
    },
    agentDocs: {},
    skillsLock: JSON.stringify(LOCK),
    graderKit: {},
  },
};

const pretty = (value: JsonValue): string => JSON.stringify(value, null, 2);

function jsonLeaves(path: string, patch: JsonObject, prefix = ''): Shipped[] {
  const at = relPath(path);
  return Object.entries(patch).flatMap(([key, value]): Shipped[] => {
    const pointer = `${prefix}/${key}`;
    const whole: Shipped = { locator: { kind: 'json', path: at, pointer }, text: pretty(value) };
    if (Array.isArray(value)) {
      const items = value
        .map(String)
        .map((item) => ({ locator: { kind: 'jsonItem', path: at, pointer, item } as const, text: item }));
      return [whole, ...items];
    }
    if (typeof value === 'object' && value !== null) return [whole, ...jsonLeaves(path, value, pointer)];
    return [whole];
  });
}

const blockOf = ({ path, name = '', comment, body }: Extract<Action, { kind: 'managedBlock' }>): Shipped[] => [
  { locator: { kind: 'block', path: relPath(path), name, comment }, text: body },
];

const scriptsOf = ({ patch }: Extract<Action, { kind: 'mergePackageJson' }>): Shipped[] =>
  Object.entries(patch.scripts ?? {}).map(([name, command]) => ({
    locator: { kind: 'json', path: relPath('package.json'), pointer: `/scripts/${name}` },
    text: pretty(command),
  }));

function shippedOf(action: Action): Shipped[] {
  if (action.kind === 'managedBlock') return blockOf(action);
  if (action.kind === 'mergePackageJson') return scriptsOf(action);
  if (action.kind === 'mergeJson') return jsonLeaves(action.path, action.patch);
  if (action.kind === 'writeFile')
    return [{ locator: { kind: 'file', path: relPath(action.path) }, text: action.contents }];
  if (action.kind !== 'appendLines') return [];
  return action.lines.map((line) => ({ locator: { kind: 'line', path: relPath(action.path), line }, text: line }));
}

const shipped: readonly Shipped[] = [
  ...buildPlan(input).flatMap(shippedOf),
  { locator: { kind: 'skill', name: 'drive' }, text: pretty(LOCK.skills.drive) },
  { locator: { kind: 'link', path: relPath('.claude/rules/ARCH-001.md') }, text: '../../.archgate/adrs/ARCH-001.md' },
  { locator: { kind: 'line', path: relPath('.gitignore'), line: 'dist ' }, text: 'dist ' },
  { locator: { kind: 'block', path: relPath('AGENTS.md'), name: 'docs', comment: 'html' }, text: '\n  indented\n\n' },
];

const BEFORE: Readonly<Record<TextLocator['kind'], readonly (string | undefined)[]>> = {
  file: [undefined, 'old\n'],
  link: [undefined, '../old.md'],
  block: [undefined, '', '#!/bin/sh\necho hi\n', '#!/bin/sh\r\necho hi\r\n', '﻿top\n'],
  json: [undefined, '{}', '{\n    "name": "app"\n}\n', '{\r\n  "name": "app"\r\n}\r\n', '﻿{"name":"app"}'],
  jsonItem: [undefined, '{"permissions":{"allow":["Bash(x)"]}}\n'],
  line: [undefined, '', 'a', 'a\r\nb\r\n'],
  skill: [undefined, `${pretty({ version: 1, skills: { other: { source: 'o' } } })}\n`],
};

const kinds = new Set(shipped.map(({ locator }) => locator.kind));

const rows = shipped.flatMap(({ locator, text }) =>
  BEFORE[locator.kind].map((before) => ({
    name: `${locator.kind} ${JSON.stringify(text).slice(0, 40)}`,
    locator,
    text,
    before,
  })),
);

describe('success cases', () => {
  describe('canonical', () => {
    it.each(rows)('reads back what inject wrote for $name into $before', ({ locator, text, before }) => {
      // ARRANGE
      const expected = canonical(locator, text);
      // ACT
      const actual = extract(locator, inject(locator, before, text));
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('covers all seven locator kinds that inject writes', () => {
      // ARRANGE
      const expected = ['block', 'file', 'json', 'jsonItem', 'line', 'link', 'skill'];
      // ACT
      const actual = [...kinds].sort();
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('canonical', () => {
    it('refuses an array item whose shipped text is another item', () => {
      // ARRANGE
      const locator: TextLocator = { kind: 'jsonItem', path: relPath('s.json'), pointer: '/allow', item: 'Bash(a)' };
      // ACT
      const attempt = () => canonical(locator, 'Bash(b)');
      // ASSERT
      expect(attempt).toThrow(/does not read back/);
    });
  });
});

describe('edge cases', () => {
  describe('canonical', () => {
    it.each([
      [
        'a block body ending in a newline',
        { kind: 'block', path: relPath('.husky/pre-push'), name: 'checks', comment: 'hash' },
        ['npx tsc --noEmit\n', 'npx tsc --noEmit'],
      ],
      [
        'a two-space JSON value',
        { kind: 'json', path: relPath('package.json'), pointer: '/engines' },
        ['{\n  "node": ">=24"\n}', '{"node":">=24"}'],
      ],
      ['a line with a trailing space', { kind: 'line', path: relPath('.gitignore'), line: 'dist ' }, ['dist ', 'dist']],
      ['a whole file', { kind: 'file', path: relPath('a.txt') }, ['a  \n\n', 'a  \n\n']],
    ] as const)('reads %s as extract reads it', (_name, locator, [text, expected]) => {
      // ARRANGE
      const wanted = expected;
      // ACT
      const actual = canonical(locator, text);
      // ASSERT
      expect(actual).toBe(wanted);
    });
  });
});
