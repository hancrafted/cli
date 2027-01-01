import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CONFIG = 'fixtures/conformance/frontmatter/markdown-harness.config.yaml';

const CORPUS_ROOT = 'fixtures/conformance/frontmatter';

const USAGE_LEAD = 'usage: hancrafted markdown';

const REJECTED = 'CONFIG_REJECTED';

const entry = resolve('../cli/src/main.ts');

let conforming = '';

let conformingConfig = '';

let locked = '';

let lockedConfig = '';

let lockedFile = '';

let sealed = '';

let canaryRoot = '';

let misspelledCanaryConfig = '';

let correctedCanaryConfig = '';

const REFUSED = 'refused';

function openingGives(path: string): string {
  try {
    readFileSync(path, 'utf8');
    return 'opened anyway — this uid bypasses the mode bit';
  } catch {
    return REFUSED;
  }
}

function mh(...args: readonly string[]): { stdout: string; stderr: string; code: number | null } {
  const run = spawnSync(process.execPath, [entry, 'markdown', ...args], { encoding: 'utf8' });
  return { stdout: run.stdout, stderr: run.stderr, code: run.status };
}

function mhIn(cwd: string, ...args: readonly string[]): { stdout: string; stderr: string; code: number | null } {
  const run = spawnSync(process.execPath, [entry, 'markdown', ...args], { encoding: 'utf8', cwd });
  return { stdout: run.stdout, stderr: run.stderr, code: run.status };
}

const LOCAL_CONFIG = 'markdown-harness.config.yaml';

const STALE_CASE = 'docs/freshness/stale.md';

const PINNED = '2026-12-01T00:00:00Z';

beforeAll(() => {
  conforming = mkdtempSync(join(tmpdir(), 'mh-check-clean-'));
  writeFileSync(join(conforming, 'ok.md'), '---\ntype: note\n---\n');
  conformingConfig = join(conforming, 'clean.config.yaml');
  writeFileSync(
    conformingConfig,
    [
      'frontmatter:',
      '  rules:',
      '    - ruleId: every-markdown-file',
      "      folders: ['./']",
      '      intent: Every markdown file says what it is',
      '      fields:',
      '        type:',
      '          presence: required',
      '',
    ].join('\n'),
  );

  locked = mkdtempSync(join(tmpdir(), 'mh-check-locked-'));
  writeFileSync(join(locked, 'readable.md'), '---\ntype: note\n---\n');
  lockedFile = join(locked, 'sealed.md');
  writeFileSync(lockedFile, '---\ntype: note\n---\n');
  chmodSync(lockedFile, 0o000);
  sealed = openingGives(lockedFile);
  lockedConfig = join(locked, 'locked.config.yaml');
  writeFileSync(
    lockedConfig,
    [
      'frontmatter:',
      '  rules:',
      '    - ruleId: every-markdown-file',
      "      folders: ['./']",
      '      intent: Governs every markdown file the walker enumerates',
      '      fields:',
      '        type:',
      '          presence: required',
      '',
    ].join('\n'),
  );

  canaryRoot = mkdtempSync(join(tmpdir(), 'mh-canary-'));
  mkdirSync(join(canaryRoot, 'docs'), { recursive: true });
  writeFileSync(join(canaryRoot, 'docs', 'a.md'), '---\ntype: note\n---\n');
  writeFileSync(join(canaryRoot, 'docs', 'b.md'), '---\ntype: note\n---\n');
  writeFileSync(join(canaryRoot, 'docs', 'c.md'), '---\ntype: note\n---\n');

  const canaryConfig = (axisKey: 'filenames' | 'fileNames'): string =>
    [
      'frontmatter:',
      '  rules:',
      '    - ruleId: canary-rule',
      "      folders: ['docs/']",
      '      excludeFiles:',
      "        - folders: ['docs/']",
      `          ${axisKey}: ['c.md']`,
      '      intent: Tests two-sided exclusion canary',
      '      fields:',
      '        type:',
      '          presence: required',
      '',
    ].join('\n');

  misspelledCanaryConfig = join(canaryRoot, 'misspelled.config.yaml');
  writeFileSync(misspelledCanaryConfig, canaryConfig('filenames'));

  correctedCanaryConfig = join(canaryRoot, 'corrected.config.yaml');
  writeFileSync(correctedCanaryConfig, canaryConfig('fileNames'));
});

afterAll(() => {
  if (lockedFile !== '') chmodSync(lockedFile, 0o644);
  rmSync(locked, { recursive: true, force: true });
  rmSync(conforming, { recursive: true, force: true });
  rmSync(canaryRoot, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('mh check', () => {
    it('reproduces the expected conformance verdict and exits 1', () => {
      // ARRANGE
      const summary = { governedFiles: 39, invalidFiles: 25, totalViolations: 29 };
      const corpusIsWrong = 1;
      const empty = '';
      // ACT
      const run = mh('check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const body = JSON.parse(run.stdout);
      // ASSERT
      expect(body.result.summary).toEqual(summary);
      expect(run.code).toBe(corpusIsWrong);
      expect(run.stderr).toBe(empty);
    });

    it('lists every file carrying a violation, in walker order', () => {
      // ARRANGE
      const paths = [
        'docs/datasets/quarterly-usage.md',
        'docs/freshness/undated.md',
        'docs/plain/blank-type.md',
        'docs/plain/broken/index.md',
        'docs/plain/broken/listed.md',
        'docs/plain/broken/mangled.md',
        'docs/plain/broken/unterminated.md',
        'docs/plain/empty-block.md',
        'docs/plain/index.md',
        'docs/plain/prose-only.md',
        'docs/plain/untyped.md',
        'docs/reference/draft-page.md',
        'docs/reference/legacy.md',
        'docs/research/blank-description.md',
        'docs/research/index.md',
        'docs/research/long-tag.md',
        'docs/research/overtagged.md',
        'docs/research/unsourced.md',
        'docs/research/untagged.md',
        'docs/skills/anonymous/SKILL.md',
        'docs/skills/legacy/SKILL.md',
        'docs/workflows/listed-title.md',
        'docs/workflows/onboarding.md',
        'docs/workflows/tagging.md',
        'docs/workflows/untitled.md',
      ];
      // ACT
      const run = mh('check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const actual = JSON.parse(run.stdout).result.files.map((file: { path: string }) => file.path);
      // ASSERT
      expect(actual).toEqual(paths);
    });

    it('reaches all nineteen violation codes', () => {
      // ARRANGE
      const codes = [
        'FRONTMATTER__ALL_OF_UNSATISFIED',
        'FRONTMATTER__ANY_OF_UNSATISFIED',
        'FRONTMATTER__CONSTRAINT_SHAPE_MISMATCH',
        'FRONTMATTER__EMPTY_REQUIRED_FIELD',
        'FRONTMATTER__EXACTLY_ONE_OF_MULTIPLE_PRESENT',
        'FRONTMATTER__EXACTLY_ONE_OF_NONE_PRESENT',
        'FRONTMATTER__FORBIDDEN',
        'FRONTMATTER__FORBIDDEN_FIELD_PRESENT',
        'FRONTMATTER__FORMAT_MISMATCH',
        'FRONTMATTER__ITEM_TOO_LONG',
        'FRONTMATTER__MISSING_REQUIRED_FIELD',
        'FRONTMATTER__PATTERN_MISMATCH',
        'FRONTMATTER__TOO_FEW_ITEMS',
        'FRONTMATTER__TOO_MANY_ITEMS',
        'FRONTMATTER__UNKNOWN_KEY_FORBIDDEN',
        'FRONTMATTER__UNPARSEABLE',
        'FRONTMATTER__VALUE_NOT_ALLOWED',
        'FRONTMATTER__VALUE_TOO_LONG',
        'FRONTMATTER__VALUE_TOO_SHORT',
      ];
      // ACT
      const run = mh('check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const files = JSON.parse(run.stdout).result.files as { modules: { violations: { violation: string }[] }[] }[];
      const reached = files.flatMap((file) =>
        file.modules.flatMap((block) => block.violations.map((found) => found.violation)),
      );
      // ASSERT
      expect([...new Set(reached)].sort()).toEqual(codes);
    });

    it('governs the corpus when an exclusion axis is spelled fileNames rather than filenames', () => {
      // ARRANGE
      const nothingWrong = 0;
      const expectedGovernedCount = 2;
      // ACT
      const run = mh('check', '--root', canaryRoot, '--config', correctedCanaryConfig);
      const summary = JSON.parse(run.stdout).result.summary;
      // ASSERT
      expect(run.code).toBe(nothingWrong);
      expect(summary.governedFiles).toBe(expectedGovernedCount);
    });
  });

  describe('mh assess', () => {
    it("answers a stale file with the Operator's sentence, echoes the instant, and exits 0", () => {
      // ARRANGE
      const expected = {
        command: 'assess',
        now: PINNED,
        module: 'frontmatter',
        agentAction: 'REVIEW',
        instruction: 'Re-verify this against the source before quoting it, then move stale_after.',
        code: 0,
      };
      // ACT
      const run = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--config', LOCAL_CONFIG, '--now', PINNED);
      const answered = JSON.parse(run.stdout) as {
        command: string;
        now: string;
        result: { modules: { module: string; agentAction: string; instruction: string }[] };
      };
      const assessment = answered.result.modules[0];
      const actual = {
        command: answered.command,
        now: answered.now,
        module: assessment.module,
        agentAction: assessment.agentAction,
        instruction: assessment.instruction,
        code: run.code,
      };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('names an unreadable governed file as unreadable rather than unassessable', () => {
      // ARRANGE
      const expected = {
        command: 'assess',
        modules: ['frontmatter'],
        path: 'sealed.md',
        now: PINNED,
        config: lockedConfig,
        result: {
          modules: [
            {
              module: 'frontmatter',
              agentAction: 'FIX_FILE',
              state: 'unreadable',
              rule: {
                ruleId: 'every-markdown-file',
                intent: 'Governs every markdown file the walker enumerates',
              },
            },
          ],
        },
        code: 0,
      };
      // ACT
      const run = mhIn(locked, 'assess', 'sealed.md', '--config', lockedConfig, '--now', PINNED);
      const answered = JSON.parse(run.stdout);
      const actual = { ...answered, code: run.code };
      // ASSERT
      expect(sealed).toBe(REFUSED);
      expect(actual).toEqual(expected);
    });

    it('echoes an instant a caller could hand straight back, when none was given', () => {
      // ARRANGE
      const instantShape = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
      const nothingWrong = 0;
      // ACT
      const first = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--config', LOCAL_CONFIG);
      const echoed = (JSON.parse(first.stdout) as { now: string }).now;
      const again = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--config', LOCAL_CONFIG, '--now', echoed);
      const firstAnswer = (JSON.parse(first.stdout) as { result: { modules: { agentAction: string }[] } }).result
        .modules[0].agentAction;
      const replayed = (JSON.parse(again.stdout) as { result: { modules: { agentAction: string }[] } }).result
        .modules[0].agentAction;
      // ASSERT
      expect(echoed).toMatch(instantShape);
      expect(replayed).toBe(firstAnswer);
      expect(again.code).toBe(nothingWrong);
    });
  });
});

describe('failure cases', () => {
  describe('mh check', () => {
    it('reports a too-short title under the Module whose rule won the file, with its intent', () => {
      // ARRANGE
      const row = {
        path: 'docs/workflows/tagging.md',
        modules: [
          {
            module: 'frontmatter',
            ruleId: 'workflows',
            ruleIntent: 'A workflow names itself and says when to reach for it',
            violations: [
              {
                field: 'title',
                value: 'Go',
                violation: 'FRONTMATTER__VALUE_TOO_SHORT',
                requirement: { minLength: 3, maxLength: 80 },
              },
            ],
          },
        ],
      };
      // ACT
      const run = mh('check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const files = JSON.parse(run.stdout).result.files as { path: string }[];
      const actual = files.find((file) => file.path === row.path);
      // ASSERT
      expect(actual).toEqual(row);
    });

    it('names a governed file it cannot open, rather than printing the usage text', () => {
      // ARRANGE
      const cannotReport = 2;
      const empty = '';
      // ACT
      const run = mh('check', '--root', locked, '--config', lockedConfig);
      // ASSERT
      expect(sealed).toBe(REFUSED);
      expect(run.code).toBe(cannotReport);
      expect(run.stdout).toBe(empty);
      expect(run.stderr).toContain(lockedFile);
      expect(run.stderr).not.toContain(USAGE_LEAD);
    });

    it('refuses an exclusion whose axis key is misspelled, rather than silently ungoverning the corpus', () => {
      // ARRANGE
      const cannotReport = 2;
      const expectedFaults = [
        { code: 'CONFIG_UNRECOGNISED_KEY', location: 'frontmatter.rules[0].excludeFiles.filenames' },
      ];
      // ACT
      const run = mh('check', '--root', canaryRoot, '--config', misspelledCanaryConfig);
      const actualFaults = JSON.parse(run.stdout).result.faults;
      // ASSERT
      expect(run.code).toBe(cannotReport);
      expect(actualFaults).toEqual(expectedFaults);
    });
  });

  describe('mh assess', () => {
    it('refuses an instant it could not compare against, on stderr, with nothing on stdout', () => {
      // ARRANGE
      const empty = '';
      const cannotReport = 2;
      // ACT
      const run = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--config', LOCAL_CONFIG, '--now', '2026-02-30T00:00:00Z');
      // ASSERT
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
      expect(run.stdout).toBe(empty);
      expect(run.code).toBe(cannotReport);
    });

    it('refuses an instant beside the one command that must stay clock-free', () => {
      // ARRANGE
      const empty = '';
      const cannotReport = 2;
      // ACT
      const run = mhIn(CORPUS_ROOT, 'check', '--config', LOCAL_CONFIG, '--now', PINNED);
      // ASSERT
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
      expect(run.stdout).toBe(empty);
      expect(run.code).toBe(cannotReport);
    });
  });
});

describe('edge cases', () => {
  describe('mh check', () => {
    it('leaves the conformance tree untouched, having only read it', () => {
      // ARRANGE
      const treeBefore = spawnSync('git', ['status', '--porcelain', CORPUS_ROOT], { encoding: 'utf8' }).stdout;
      // ACT
      mh('check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const treeAfter = spawnSync('git', ['status', '--porcelain', CORPUS_ROOT], { encoding: 'utf8' }).stdout;
      // ASSERT
      expect(treeAfter).toBe(treeBefore);
    });

    it('exits 0 on a corpus with nothing wrong with it', () => {
      // ARRANGE
      const nothingWrong = 0;
      const clean = { governedFiles: 1, invalidFiles: 0, totalViolations: 0 };
      // ACT
      const run = mh('check', '--root', conforming, '--config', conformingConfig);
      // ASSERT
      expect(run.code).toBe(nothingWrong);
      expect(JSON.parse(run.stdout).result.summary).toEqual(clean);
    });
  });

  describe('mh assess', () => {
    it('claims ungoverned only after every Module passes the path by', () => {
      // ARRANGE
      const expected = { agentAction: 'PROCEED', state: 'ungoverned' };
      // ACT
      const run = mhIn(
        CORPUS_ROOT,
        'assess',
        'docs/research/vendor/upstream.md',
        '--config',
        LOCAL_CONFIG,
        '--now',
        PINNED,
      );
      const actual = JSON.parse(run.stdout).result;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses a root beside an assessment, which answers about one path', () => {
      // ARRANGE
      const empty = '';
      const cannotReport = 2;
      // ACT
      const run = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--root', '.', '--config', LOCAL_CONFIG);
      // ASSERT
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
      expect(run.stdout).toBe(empty);
      expect(run.code).toBe(cannotReport);
    });

    it('reports a config it could not trust in the same envelope, on stdout, and exits 2', () => {
      // ARRANGE
      const expected = { error: REJECTED, command: 'assess', stderr: '', code: 2 };
      // ACT
      const run = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--config', 'nothing-here.yaml', '--now', PINNED);
      const answered = JSON.parse(run.stdout) as { command: string; result: { error: string } };
      const actual = { error: answered.result.error, command: answered.command, stderr: run.stderr, code: run.code };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('names assess and --now in the synopsis it prints when refused', () => {
      // ARRANGE
      const assessFlag = 'assess';
      const nowFlag = '--now';
      // ACT
      const printed = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--now', 'yesterday').stderr;
      // ASSERT
      expect(printed).toContain(assessFlag);
      expect(printed).toContain(nowFlag);
    });
  });
});
