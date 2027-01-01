import { describe, expect, it } from 'vitest';

import { planSync } from './plan.pure.ts';
import type { Change, Desired, Observed } from './sync.types.ts';

const DOC = '.archgate/adrs/HADR-001-content.md';
const TYPES = '.archgate/rules.d.ts';
const LINK = '.claude/rules/hadr-001-content.md';

const desired: Desired = {
  files: [{ path: DOC, text: 'doc' }],
  seeds: [{ path: TYPES, text: 'types' }],
  domains: { 'harness-adr': 'HADR' },
  links: [{ path: LINK, target: '../../.archgate/adrs/HADR-001-content.md' }],
  unscopedLinks: ['.claude/rules/hadr-002-plain.md'],
  retire: { stems: ['HADR-001-old', 'GEN-001-adr'], rules: [] },
  droppedDomains: ['harness-module'],
};

const inSync: Observed = {
  unreadable: [],
  texts: { [DOC]: 'doc', [TYPES]: 'types' },
  config: { baseBranch: 'origin/main', domains: { 'harness-adr': 'HADR', architecture: 'ARCH' } },
  adrFolder: ['HADR-001-content.md', 'ARCH-001-binary.md'],
  links: { [LINK]: 'ok' },
  ruleLinks: ['hadr-001-content.md', 'arch-001-binary.md'],
};

const observed = (changes: Partial<Observed>): Observed => ({ ...inSync, ...changes });

describe('success cases', () => {
  describe('planSync', () => {
    it('plans nothing for a project that already matches the packs', () => {
      // ARRANGE
      const current = inSync;
      // ACT
      const actual = planSync(desired, current).changes;
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('plans every write, the domain registration and every link for an empty project, in that order', () => {
      // ARRANGE
      const empty: Observed = { unreadable: [], texts: {}, config: undefined, adrFolder: [], links: {}, ruleLinks: [] };
      const expected: Change[] = [
        { kind: 'write', path: DOC, text: 'doc', why: 'missing' },
        { kind: 'write', path: TYPES, text: 'types', why: 'missing' },
        {
          kind: 'config',
          path: '.archgate/config.json',
          text: '{\n  "domains": {\n    "harness-adr": "HADR"\n  }\n}\n',
        },
        { kind: 'link', path: LINK, target: '../../.archgate/adrs/HADR-001-content.md', why: 'missing' },
      ];
      // ACT
      const actual = planSync(desired, empty).changes;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('leaves a seeded file alone once the project has one, whatever it says', () => {
      // ARRANGE
      const regenerated = observed({ texts: { [DOC]: 'doc', [TYPES]: 'written by the tool that owns it' } });
      // ACT
      const actual = planSync(desired, regenerated).changes;
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('rewrites a hand-edited file', () => {
      // ARRANGE
      const edited = observed({ texts: { [DOC]: 'doc, edited by hand', [TYPES]: 'types' } });
      // ACT
      const actual = planSync(desired, edited).changes;
      // ASSERT
      expect(actual).toEqual([{ kind: 'write', path: DOC, text: 'doc', why: 'differs' }]);
    });

    it('deletes a retired ADR and removes the link that pointed at it', () => {
      // ARRANGE
      const stale = observed({
        adrFolder: ['HADR-001-content.md', 'HADR-001-old.md', 'HADR-001-old.rules.ts', 'GEN-001-adr.md'],
        ruleLinks: ['hadr-001-content.md', 'hadr-001-old.md'],
      });
      // ACT
      const actual = planSync(desired, stale).changes;
      // ASSERT
      expect(actual).toEqual([
        { kind: 'delete', path: '.archgate/adrs/HADR-001-old.md' },
        { kind: 'delete', path: '.archgate/adrs/HADR-001-old.rules.ts' },
        { kind: 'delete', path: '.archgate/adrs/GEN-001-adr.md' },
        { kind: 'unlink', path: '.claude/rules/hadr-001-old.md' },
      ]);
    });

    it('removes the link of a shipped ADR that has no paths: scope any more', () => {
      // ARRANGE
      const linked = observed({ ruleLinks: ['hadr-001-content.md', 'hadr-002-plain.md'] });
      // ACT
      const actual = planSync(desired, linked).changes;
      // ASSERT
      expect(actual).toEqual([{ kind: 'unlink', path: '.claude/rules/hadr-002-plain.md' }]);
    });

    it.each([
      ['missing', 'missing'],
      ['wrong', 'wrong'],
    ] as const)('relinks a scoped ADR whose link state is %s', (state, why) => {
      // ARRANGE
      const broken = observed({ links: { [LINK]: state } });
      // ACT
      const actual = planSync(desired, broken).changes;
      // ASSERT
      expect(actual).toEqual([{ kind: 'link', path: LINK, target: '../../.archgate/adrs/HADR-001-content.md', why }]);
    });

    it('registers a missing domain without dropping the other keys of the config', () => {
      // ARRANGE
      const unregistered = observed({ config: { baseBranch: 'origin/main', domains: { architecture: 'ARCH' } } });
      const expected = {
        baseBranch: 'origin/main',
        domains: { architecture: 'ARCH', 'harness-adr': 'HADR' },
      };
      // ACT
      const [change] = planSync(desired, unregistered).changes;
      // ASSERT
      expect(change?.kind === 'config' && JSON.parse(change.text)).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('planSync', () => {
    it('never touches a repo-only ADR, its link or an ADR in a pack domain that the packs never shipped', () => {
      // ARRANGE
      const repoOnly = observed({
        adrFolder: ['HADR-001-content.md', 'ARCH-001-binary.md', 'ARCH-001-binary.rules.ts', 'HADR-009-ours.md'],
        ruleLinks: ['hadr-001-content.md', 'arch-001-binary.md', 'hadr-009-ours.md'],
      });
      // ACT
      const actual = planSync(desired, repoOnly).changes;
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('leaves the files and links of a pack nobody selected alone', () => {
      // ARRANGE
      const unselected = observed({
        adrFolder: ['HADR-001-content.md', 'HMOD-001-layout.md', 'HMOD-001-layout.rules.ts'],
        ruleLinks: ['hadr-001-content.md', 'hmod-001-layout.md'],
      });
      // ACT
      const actual = planSync(desired, unselected).changes;
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('plans no change for a file or folder at a link path and reports it as a conflict', () => {
      // ARRANGE
      const occupied = observed({ links: { [LINK]: 'other' } });
      // ACT
      const actual = planSync(desired, occupied);
      // ASSERT
      expect(actual).toEqual({ changes: [], conflicts: [{ path: LINK }] });
    });

    it('overrides a domain registered under a different prefix', () => {
      // ARRANGE
      const wrongPrefix = observed({ config: { domains: { 'harness-adr': 'OTHER' } } });
      // ACT
      const [change] = planSync(desired, wrongPrefix).changes;
      // ASSERT
      expect(change?.kind === 'config' && JSON.parse(change.text)).toEqual({ domains: { 'harness-adr': 'HADR' } });
    });
  });
});

describe('edge cases', () => {
  describe('planSync', () => {
    it('does not remove the link of an ADR it is about to link', () => {
      // ARRANGE
      const wrongLink = observed({ links: { [LINK]: 'wrong' }, ruleLinks: ['hadr-001-content.md'] });
      // ACT
      const kinds = planSync(desired, wrongLink).changes.map((change) => change.kind);
      // ASSERT
      expect(kinds).toEqual(['link']);
    });

    it('plans the same changes twice for the same observation', () => {
      // ARRANGE
      const stale = observed({ texts: {}, adrFolder: ['HADR-001-old.md'] });
      // ACT
      const actual = [planSync(desired, stale).changes, planSync(desired, stale).changes];
      // ASSERT
      expect(actual[0]).toEqual(actual[1]);
    });
  });
});
