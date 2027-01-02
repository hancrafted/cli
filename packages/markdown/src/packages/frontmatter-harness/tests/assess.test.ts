import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { checkModules } from '../../foundation/lib/config/module-sections.pure.ts';
import { assessPath } from '../assess.ts';
import { frontmatterModule } from '../module.ts';

const { markdown } = parse(readFileSync('fixtures/conformance/frontmatter/hancrafted.config.yaml', 'utf8'));
const { value: settings } = checkModules(markdown, [frontmatterModule]);
if (settings === undefined) throw new Error('the conformance config must load for this suite to mean anything');
const section = settings.sectionFor(frontmatterModule);
if (section === undefined)
  throw new Error('the conformance config must name this Module for this suite to mean anything');

const CORPUS_ROOT = fileURLToPath(new URL('../../../../fixtures/conformance/frontmatter', import.meta.url));

const NOW = '2026-12-01T00:00:00Z';

const STALE = 'docs/freshness/stale.md';
const FRESH = 'docs/freshness/fresh.md';

let unreadableRoot = '';

beforeAll(() => {
  unreadableRoot = mkdtempSync(join(tmpdir(), 'mh-assess-unreadable-'));
  mkdirSync(join(unreadableRoot, 'docs', 'freshness', 'unreadable.md'), { recursive: true });
});

afterAll(() => {
  rmSync(unreadableRoot, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('assessPath', () => {
    it('answers a stale file in full: the action, the sentence, the evidence and the rule', () => {
      // ARRANGE
      const expected = {
        agentAction: 'REVIEW',
        instruction: 'Re-verify this against the source before quoting it, then move stale_after.',
        state: 'stale',
        source: 'rule',
        evidence: { field: 'stale_after', value: '2026-11-24T00:00:00Z' },
        rule: { ruleId: 'freshness', intent: 'A page that goes out of date says when to stop trusting it' },
      };
      // ACT
      const actual = assessPath({ root: CORPUS_ROOT, path: STALE }, section, NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers a fresh file with the evidence but no sentence of anyones', () => {
      // ARRANGE
      const expected = {
        agentAction: 'PROCEED',
        state: 'fresh',
        evidence: { field: 'stale_after', value: '2027-06-01T00:00:00Z' },
        rule: { ruleId: 'freshness', intent: 'A page that goes out of date says when to stop trusting it' },
      };
      // ACT
      const actual = assessPath({ root: CORPUS_ROOT, path: FRESH }, section, NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('assessPath', () => {
    it('asks for a repair when a governed file never said when it goes stale', () => {
      // ARRANGE
      const expected = {
        agentAction: 'FIX_FILE',
        state: 'unassessable',
        rule: { ruleId: 'freshness', intent: 'A page that goes out of date says when to stop trusting it' },
      };
      // ACT
      const actual = assessPath({ root: CORPUS_ROOT, path: 'docs/freshness/undated.md' }, section, NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers about a governed path with nothing at it, naming the rule that will judge it', () => {
      // ARRANGE
      const expected = {
        agentAction: 'PROCEED',
        state: 'absent',
        rule: { ruleId: 'freshness', intent: 'A page that goes out of date says when to stop trusting it' },
      };
      // ACT
      const actual = assessPath({ root: CORPUS_ROOT, path: 'docs/freshness/not-written-yet.md' }, section, NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps an unreadable governed file distinct from a file with no freshness claim', () => {
      // ARRANGE
      const expected = {
        agentAction: 'FIX_FILE',
        state: 'unreadable',
        rule: { ruleId: 'freshness', intent: 'A page that goes out of date says when to stop trusting it' },
      };
      // ACT
      const actual = assessPath({ root: unreadableRoot, path: 'docs/freshness/unreadable.md' }, section, NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('assessPath', () => {
    it('passes by a path no rule selects, without opening anything', () => {
      // ARRANGE
      const expected = undefined;
      // ACT
      const actual = assessPath({ root: CORPUS_ROOT, path: 'docs/research/vendor/upstream.md' }, section, NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('uses the instant it was given, so the same file answers both ways', () => {
      // ARRANGE
      const beforeExpiry = '2026-01-01T00:00:00Z';
      const afterExpiry = '2027-01-01T00:00:00Z';
      const expected = ['PROCEED', 'REVIEW'];
      // ACT
      const actual = [
        assessPath({ root: CORPUS_ROOT, path: STALE }, section, beforeExpiry)?.agentAction,
        assessPath({ root: CORPUS_ROOT, path: STALE }, section, afterExpiry)?.agentAction,
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('never opens an ungoverned directory, because governance is decided before the read', () => {
      // ARRANGE
      const expected = undefined;
      // ACT
      const actual = assessPath({ root: CORPUS_ROOT, path: 'docs/freshness' }, section, NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
