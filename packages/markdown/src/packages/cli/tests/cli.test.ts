import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CONFIG = 'fixtures/conformance/frontmatter/markdown-harness.config.yaml';
const CORPUS_ROOT = 'fixtures/conformance/frontmatter';
const USAGE_LEAD = 'usage: hancrafted markdown';
const REJECTED = 'CONFIG_REJECTED';
const GOVERNED = 'governed';
const INVISIBLE = 'invisible';

const entry = resolve('../cli/src/main.ts');

let planted = '';
let plantedConfig = '';

let conforming = '';
let conformingConfig = '';

let locked = '';
let lockedConfig = '';
let lockedFile = '';
let sealed = '';

let configless = '';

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

beforeAll(() => {
  planted = mkdtempSync(join(tmpdir(), 'mh-cli-audit-'));

  mkdirSync(join(planted, 'node_modules', 'pkg'), { recursive: true });
  mkdirSync(join(planted, '.git'), { recursive: true });

  writeFileSync(join(planted, 'kept.md'), '');
  writeFileSync(join(planted, 'node_modules', 'pkg', 'refused.md'), '');
  writeFileSync(join(planted, '.git', 'refused.md'), '');

  configless = mkdtempSync(join(tmpdir(), 'mh-no-config-'));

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

  plantedConfig = join(planted, 'walker.config.yaml');
  writeFileSync(
    plantedConfig,
    [
      'frontmatter:',
      '  rules:',
      '    - ruleId: every-markdown-file',
      "      folders: ['./', 'node_modules/', 'node_modules/pkg/', '.git/']",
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
  rmSync(planted, { recursive: true, force: true });
  rmSync(conforming, { recursive: true, force: true });
  rmSync(configless, { recursive: true, force: true });
  rmSync(canaryRoot, { recursive: true, force: true });
});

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
const BOTH_MODULES = ['frontmatter', 'body-structure'];
const INTEGRATED_ROOT = 'fixtures/conformance/integrated/docs/headings__nested-spine-beside-frontmatter';
const INTEGRATED_CONFIG = `${INTEGRATED_ROOT}/markdown-harness.config.yaml`;

describe('success cases', () => {
  describe('mh', () => {
    it('associates every batch occurrence with its normalized answer', () => {
      // ARRANGE
      const envelope = {
        command: 'query',
        batch: true,
        modules: ['frontmatter', 'body-structure'],
        paths: ['./README.md', 'README.md', './README.md'],
        config: CONFIG,
        result: {
          results: [
            { governance: 'invisible', path: 'README.md' },
            { governance: 'invisible', path: 'README.md' },
            { governance: 'invisible', path: 'README.md' },
          ],
        },
      };
      const expected = { code: 0, stdout: `${JSON.stringify(envelope, null, 2)}\n`, stderr: '' };
      // ACT
      const run = mh('query', '--batch', './README.md', 'README.md', './README.md', '--config', CONFIG);
      // ASSERT
      expect(run).toEqual(expected);
    });

    it('documents the multi-path batch contract in help', () => {
      // ARRANGE
      const expected = [
        'query  --batch <path> [<path> ...]',
        '--batch          query only; accepts one or more paths',
        'result.results[n]',
        'raw paths[n]',
      ];
      // ACT
      const run = mh('--help');
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.stderr).toBe('');
      for (const phrase of expected) expect(run.stdout).toContain(phrase);
    });

    it('returns ordered candidate claims without reading or creating the requested document', () => {
      // ARRANGE
      const config = [
        'frontmatter:',
        '  rules:',
        '    - ruleId: metadata',
        '      folders: [docs/candidates/]',
        '      intent: Every candidate names its type.',
        '      fields:',
        '        type: { presence: required }',
        '    - ruleId: front-only',
        '      folders: [docs/front/]',
        '      excludeFiles:',
        '        - { folders: [docs/front/], fileNames: [excluded.md] }',
        '      intent: Frontmatter only.',
        '      fields:',
        '        title: { presence: required }',
        'body-structure:',
        '  rules:',
        '    - { ruleId: guide, folders: [docs/candidates/], types: [guide], intent: Guide heading., headings: [{ purpose: heading, level: 1 }] }',
        '    - { ruleId: report, folders: [docs/candidates/], types: [report], intent: Report heading., headings: [{ purpose: heading, level: 2 }] }',
        '    - { ruleId: fallback, folders: [docs/candidates/], intent: Fallback heading., headings: [{ purpose: heading, level: 1 }] }',
        '    - { ruleId: shadowed, folders: [docs/candidates/], intent: Shadowed heading., headings: [{ purpose: heading, level: 1 }] }',
        '    - { ruleId: body-only, folders: [docs/body/], intent: Body only., headings: [{ purpose: heading, level: 2 }] }',
        '',
      ].join('\n');
      const configPath = join(canaryRoot, 'markdown-harness.config.yaml');
      const directory = join(canaryRoot, 'docs', 'candidates');
      const document = join(directory, 'new.md');
      const content = '---\ntype: report\n---\n# conflicting content\n';
      writeFileSync(configPath, config);
      const expected = {
        command: 'query',
        batch: true,
        modules: ['frontmatter', 'body-structure'],
        paths: [
          'docs/candidates/new.md',
          'docs/front/new.md',
          'docs/body/new.md',
          'docs/front/excluded.md',
          'node_modules/docs/front/new.md',
          'docs/unselected.md',
        ],
        config: 'markdown-harness.config.yaml',
        result: {
          results: [
            {
              governance: 'governed',
              path: 'docs/candidates/new.md',
              modules: [
                {
                  module: 'frontmatter',
                  rule: { ruleId: 'metadata', intent: 'Every candidate names its type.' },
                  requirements: { fields: [{ field: 'type', presence: 'required' }] },
                },
                {
                  module: 'body-structure',
                  rule: { ruleId: 'guide', intent: 'Guide heading.' },
                  requirements: { types: ['guide'], headings: [{ purpose: 'heading', level: 1 }] },
                },
                {
                  module: 'body-structure',
                  rule: { ruleId: 'report', intent: 'Report heading.' },
                  requirements: { types: ['report'], headings: [{ purpose: 'heading', level: 2 }] },
                },
                {
                  module: 'body-structure',
                  rule: { ruleId: 'fallback', intent: 'Fallback heading.' },
                  requirements: { headings: [{ purpose: 'heading', level: 1 }] },
                },
              ],
            },
            {
              governance: 'governed',
              path: 'docs/front/new.md',
              modules: [
                {
                  module: 'frontmatter',
                  rule: { ruleId: 'front-only', intent: 'Frontmatter only.' },
                  requirements: { fields: [{ field: 'title', presence: 'required' }] },
                },
              ],
            },
            {
              governance: 'governed',
              path: 'docs/body/new.md',
              modules: [
                {
                  module: 'body-structure',
                  rule: { ruleId: 'body-only', intent: 'Body only.' },
                  requirements: { headings: [{ purpose: 'heading', level: 2 }] },
                },
              ],
            },
            { governance: 'invisible', path: 'docs/front/excluded.md' },
            { governance: 'invisible', path: 'node_modules/docs/front/new.md' },
            { governance: 'invisible', path: 'docs/unselected.md' },
          ],
        },
      };
      const expectedRun = { code: 0, stdout: `${JSON.stringify(expected, null, 2)}\n`, stderr: '' };
      const beforeAbsent = existsSync(directory);
      const beforePaths = expected.paths.map((path) => existsSync(join(canaryRoot, path)));
      // ACT
      const absent = mhIn(canaryRoot, 'query', '--batch', ...expected.paths);
      const afterAbsent = existsSync(directory);
      const afterPaths = expected.paths.map((path) => existsSync(join(canaryRoot, path)));
      mkdirSync(directory);
      writeFileSync(document, content);
      const beforeContent = readFileSync(document, 'utf8');
      const written = mhIn(canaryRoot, 'query', '--batch', ...expected.paths);
      const afterContent = readFileSync(document, 'utf8');
      // ASSERT
      expect(absent).toEqual(expectedRun);
      expect(written).toEqual(expectedRun);
      expect(beforeAbsent).toBe(false);
      expect(afterAbsent).toBe(beforeAbsent);
      expect(afterPaths).toEqual(beforePaths);
      expect(afterContent).toBe(beforeContent);
    });

    it('answers a one-path batch with an ordered envelope', () => {
      // ARRANGE
      const expected = {
        command: 'query',
        batch: true,
        modules: ['frontmatter', 'body-structure'],
        paths: ['./README.md'],
        config: CONFIG,
        result: { results: [{ governance: 'invisible', path: 'README.md' }] },
      };
      const expectedRun = { code: 0, stdout: `${JSON.stringify(expected, null, 2)}\n`, stderr: '' };
      // ACT
      const run = mh('query', '--batch', './README.md', '--config', CONFIG);
      // ASSERT
      expect(run).toEqual(expectedRun);
    });

    it('answers a governed query on stdout and exits 0', () => {
      // ARRANGE
      const success = 0;
      const empty = '';
      // ACT
      const run = mh('query', 'docs/reference/api-limits.md', '--config', CONFIG);
      // ASSERT
      expect(run.code).toBe(success);
      expect(run.stderr).toBe(empty);
      expect(JSON.parse(run.stdout).result.governance).toBe(GOVERNED);
    });

    it('answers an audit on stdout and exits 0', () => {
      // ARRANGE
      const success = 0;
      const empty = '';
      const auditing = 'audit';
      // ACT
      const run = mh('audit', '--root', CORPUS_ROOT, '--config', CONFIG);
      // ASSERT
      expect(run.code).toBe(success);
      expect(run.stderr).toBe(empty);
      expect(JSON.parse(run.stdout).command).toBe(auditing);
    });

    it('nests every rule row under the Module that declared it', () => {
      // ARRANGE
      const declaredRules = 10;
      const moduleName = 'frontmatter';
      const rowShape = ['rule', 'won', 'shadowed', 'shadowedBy', 'excluded'];
      // ACT
      const run = mh('audit', '--root', CORPUS_ROOT, '--config', CONFIG);
      const modules = JSON.parse(run.stdout).result.modules;
      const rows = modules[0].rules;
      // ASSERT
      expect(modules[0].module).toBe(moduleName);
      expect(rows).toHaveLength(declaredRules);
      expect(Object.keys(rows[0])).toEqual(rowShape);
    });

    it('nests what the config asks of a path under the Module asking it', () => {
      // ARRANGE
      const expected = [{ module: 'frontmatter', ruleId: 'reference' }];
      // ACT
      const run = mh('query', 'docs/reference/api-limits.md', '--config', CONFIG);
      const result = JSON.parse(run.stdout).result as { modules: { module: string; rule: { ruleId: string } }[] };
      const actual = result.modules.map((block) => ({ module: block.module, ruleId: block.rule.ruleId }));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers an ungoverned path as invisible and still exits 0', () => {
      // ARRANGE
      const success = 0;
      // ACT
      const run = mh('query', 'README.md', '--config', CONFIG);
      const body = JSON.parse(run.stdout);
      // ASSERT
      expect(run.code).toBe(success);
      expect(body.result.governance).toBe(INVISIBLE);
      expect(body.result.modules).toBe(undefined);
    });
  });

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

  describe('mh --help', () => {
    it('answers on stdout and exits 0', () => {
      // ARRANGE
      const nothingWrong = 0;
      const empty = '';
      // ACT
      const run = mh('--help');
      // ASSERT
      expect(run.code).toBe(nothingWrong);
      expect(run.stderr).toBe(empty);
      expect(run.stdout.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });

    it('names all four reporting commands and the exit codes a caller must read', () => {
      // ARRANGE
      const commands = ['check', 'query', 'audit', 'assess'];
      const contract = 'CONFIG_REJECTED';
      const reference = 'https://github.com/hancrafted/markdown-harness';
      // ACT
      const help = mh('--help').stdout;
      // ASSERT
      for (const command of commands) expect(help).toContain(command);
      expect(help).toContain(contract);
      expect(help).toContain(reference);
    });
  });

  describe('mh <module-key> <command>', () => {
    it('names every Module that implements the command when no Module is named', () => {
      // ARRANGE
      const expected = { code: 1, modules: BOTH_MODULES };
      // ACT
      const run = mh('check', '--root', INTEGRATED_ROOT, '--config', INTEGRATED_CONFIG);
      const actual = { code: run.code, modules: JSON.parse(run.stdout).modules };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('runs only the named Module, and its exit code reflects only that Module', () => {
      // ARRANGE
      const expected = {
        full: { code: 1, modules: BOTH_MODULES },
        scoped: { code: 0, modules: ['body-structure'], invalidFiles: 0 },
      };
      // ACT
      const full = mh('check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const scoped = mh('body-structure', 'check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const scopedBody = JSON.parse(scoped.stdout);
      const actual = {
        full: { code: full.code, modules: JSON.parse(full.stdout).modules },
        scoped: {
          code: scoped.code,
          modules: scopedBody.modules,
          invalidFiles: scopedBody.result.summary.invalidFiles,
        },
      };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers a scoped query with only the claims of the named Module', () => {
      // ARRANGE
      const expected = { modules: ['frontmatter'], blocks: ['frontmatter'] };
      // ACT
      const run = mh('frontmatter', 'query', 'docs/titles/new.md', '--config', INTEGRATED_CONFIG);
      const body = JSON.parse(run.stdout) as { modules: string[]; result: { modules?: { module: string }[] } };
      const actual = { modules: body.modules, blocks: (body.result.modules ?? []).map((block) => block.module) };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('names only the Modules that implement assess on an unscoped assessment', () => {
      // ARRANGE
      const expected = { code: 0, modules: ['frontmatter'] };
      // ACT
      const run = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--config', LOCAL_CONFIG, '--now', PINNED);
      const actual = { code: run.code, modules: JSON.parse(run.stdout).modules };
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('mh', () => {
    it('preserves ordered config faults in one batch rejection', () => {
      // ARRANGE
      const config = 'fixtures/conformance/rejected-config/frontmatter__fault-order/markdown-harness.config.yaml';
      const envelope = {
        command: 'query',
        batch: true,
        modules: ['body-structure'],
        paths: ['docs/new.md', 'docs/other.md'],
        config,
        result: {
          error: 'CONFIG_REJECTED',
          faults: [
            { code: 'CONFIG_UNRECOGNISED_KEY', location: 'not-a-module' },
            { code: 'CONFIG_UNRECOGNISED_KEY', location: 'frontmatter.not-a-section-key' },
            { code: 'CONFIG_DUPLICATE_RULE_ID', location: 'frontmatter.rules[1].ruleId' },
            { code: 'CONFIG_EMPTY_INTENT', location: 'frontmatter.rules[0].intent' },
            { code: 'CONFIG_MISSING_PATTERN_INTENT', location: 'frontmatter.rules[1].fields.slug' },
          ],
        },
      };
      const expected = { code: 2, stdout: `${JSON.stringify(envelope, null, 2)}\n`, stderr: '' };
      // ACT
      const run = mh('body-structure', 'query', '--batch', 'docs/new.md', 'docs/other.md', '--config', config);
      // ASSERT
      expect(run).toEqual(expected);
    });

    it('rejects an unreadable config with the batch question', () => {
      // ARRANGE
      const config = 'fixtures/conformance/rejected-config';
      const envelope = {
        command: 'query',
        batch: true,
        modules: ['frontmatter', 'body-structure'],
        paths: ['docs/new.md'],
        config,
        result: { error: 'CONFIG_REJECTED', faults: [{ code: 'CONFIG_UNREADABLE', location: config }] },
      };
      const expected = { code: 2, stdout: `${JSON.stringify(envelope, null, 2)}\n`, stderr: '' };
      // ACT
      const run = mh('query', '--batch', 'docs/new.md', '--config', config);
      // ASSERT
      expect(run).toEqual(expected);
    });

    it('refuses invalid batch invocations without a partial answer', () => {
      // ARRANGE
      const invocations = [
        ['query', '--batch'],
        ['query', 'one.md', 'two.md'],
        ['query', '--batch', '--batch', 'one.md'],
        ['check', '--batch'],
        ['audit', '--batch'],
        ['assess', '--batch', 'one.md'],
        ['--help', '--batch'],
        ['query', '--batch', 'one.md', '--root', '.'],
        ['query', '--batch', 'one.md', '--now', '2026-01-01T00:00:00Z'],
        ['query', '--batch', 'one.md', '--unknown'],
        ['query', '--batch', '--config', '--batch', 'one.md'],
        ['--batch'],
      ];
      const expected = invocations.map(() => ({ code: 2, stdout: '', lead: USAGE_LEAD }));
      // ACT
      const actual = invocations.map((args) => {
        const run = mh(...args);
        return { code: run.code, stdout: run.stdout, lead: run.stderr.slice(0, USAGE_LEAD.length) };
      });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses --intents outside query and when repeated', () => {
      // ARRANGE
      const invocations = [
        ['check', '--intents'],
        ['audit', '--intents'],
        ['assess', '--intents', 'one.md'],
        ['--help', '--intents'],
        ['query', '--intents', '--intents', 'one.md'],
        ['query', '--intents'],
        ['query', '--intents', 'one.md', '--root', '.'],
      ];
      const expected = invocations.map(() => ({ code: 2, stdout: '', lead: USAGE_LEAD }));
      // ACT
      const actual = invocations.map((args) => {
        const run = mh(...args);
        return { code: run.code, stdout: run.stdout, lead: run.stderr.slice(0, USAGE_LEAD.length) };
      });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('marks the intents view and answers an invisible path as the full view does', () => {
      // ARRANGE
      const expected = {
        code: 0,
        stdout: `${JSON.stringify(
          {
            command: 'query',
            batch: true,
            intents: true,
            modules: ['frontmatter', 'body-structure'],
            paths: ['./README.md', 'README.md'],
            config: CONFIG,
            result: {
              results: [
                { governance: 'invisible', path: 'README.md' },
                { governance: 'invisible', path: 'README.md' },
              ],
            },
          },
          null,
          2,
        )}\n`,
        stderr: '',
      };
      // ACT
      const run = mh('query', '--batch', '--intents', './README.md', 'README.md', '--config', CONFIG);
      // ASSERT
      expect(run).toEqual(expected);
    });

    it('answers a rejected config under --intents with the same CONFIG_REJECTED result', () => {
      // ARRANGE
      const config =
        'fixtures/conformance/rejected-config/body-structure__invalid-purpose/markdown-harness.config.yaml';
      const full = mh('query', 'docs/new.md', '--config', config);
      const expected = { code: full.code, result: (JSON.parse(full.stdout) as { result: unknown }).result };
      // ACT
      const run = mh('query', '--intents', 'docs/new.md', '--config', config);
      // ASSERT
      expect({ code: run.code, result: (JSON.parse(run.stdout) as { result: unknown }).result }).toEqual(expected);
    });

    it('describes --intents in help', () => {
      // ARRANGE
      const expected = ['query  --intents <path>', '--intents        query only; may combine with --batch'];
      // ACT
      const run = mh('--help');
      // ASSERT
      expect(expected.filter((line) => !run.stdout.includes(line))).toEqual([]);
    });

    it('rejects a fault outside the selected Module in one batch envelope', () => {
      // ARRANGE
      const config =
        'fixtures/conformance/rejected-config/body-structure__invalid-purpose/markdown-harness.config.yaml';
      const expected = {
        command: 'query',
        batch: true,
        modules: ['frontmatter'],
        paths: ['docs/new.md'],
        config,
        result: {
          error: 'CONFIG_REJECTED',
          faults: [{ code: 'CONFIG_INVALID_VALUE', location: 'body-structure.rules[0].headings[0].purpose' }],
        },
      };
      const expectedRun = { code: 2, stdout: `${JSON.stringify(expected, null, 2)}\n`, stderr: '' };
      // ACT
      const run = mh('frontmatter', 'query', '--batch', 'docs/new.md', '--config', config);
      // ASSERT
      expect(run).toEqual(expectedRun);
    });

    it('rejects malformed YAML with its batch question on stdout', () => {
      // ARRANGE
      const config = 'fixtures/conformance/rejected-config/file__config-not-yaml/markdown-harness.config.yaml';
      const expected = {
        command: 'query',
        batch: true,
        modules: ['frontmatter', 'body-structure'],
        paths: ['docs/new.md'],
        config,
        result: { error: 'CONFIG_REJECTED', faults: [{ code: 'CONFIG_NOT_YAML', location: config }] },
      };
      const expectedRun = { code: 2, stdout: `${JSON.stringify(expected, null, 2)}\n`, stderr: '' };
      // ACT
      const run = mh('query', 'docs/new.md', '--config', config, '--batch');
      // ASSERT
      expect(run).toEqual(expectedRun);
    });

    it('puts usage on stderr, nothing on stdout, and exits 2', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('--verbose');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stdout).toBe(empty);
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });

    it('puts a rejected config on stdout, nothing on stderr, and exits 2', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('query', 'docs/a.md', '--config', 'no-such-config.yaml');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stderr).toBe(empty);
      expect(JSON.parse(run.stdout).result.error).toBe(REJECTED);
    });

    it('defaults the bare invocation to check and rejects the missing default config', () => {
      // ARRANGE
      const refused = 2;
      const checking = 'check';
      const notFound = 'CONFIG_NOT_FOUND';
      const empty = '';
      // ACT
      const run = mhIn(configless);
      const body = JSON.parse(run.stdout);
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stderr).toBe(empty);
      expect(body.command).toBe(checking);
      expect(body.result.faults.map((fault: { code: string }) => fault.code)).toEqual([notFound]);
    });

    it('refuses a root that does not exist rather than auditing an empty corpus', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('audit', '--root', 'no-such-directory', '--config', CONFIG);
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stdout).toBe(empty);
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });

    it('rejects a config on stdout even though the command was audit', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('audit', '--root', CORPUS_ROOT, '--config', 'no-such-config.yaml');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stderr).toBe(empty);
      expect(JSON.parse(run.stdout).result.error).toBe(REJECTED);
    });

    it('refuses a root combined with a query', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('--root', 'docs', 'query', 'docs/a.md');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stdout).toBe(empty);
    });
  });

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

  describe('mh --help', () => {
    it('refuses help beside a real command, on stderr and exit 2', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('check', '--help');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stdout).toBe(empty);
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });
  });

  describe('mh <module-key> <command>', () => {
    it('refuses a scoped command the Module does not implement, naming the Modules that do', () => {
      // ARRANGE
      const expected = { code: 2, stdout: '' };
      const reason = 'body-structure does not implement assess; frontmatter does';
      // ACT
      const run = mhIn(CORPUS_ROOT, 'body-structure', 'assess', STALE_CASE, '--config', LOCAL_CONFIG);
      // ASSERT
      expect({ code: run.code, stdout: run.stdout }).toEqual(expected);
      expect(run.stderr).toContain(reason);
      expect(run.stderr).toContain(USAGE_LEAD);
    });

    it('refuses an unknown Module name, naming the known Modules', () => {
      // ARRANGE
      const expected = { code: 2, stdout: '' };
      const reason =
        '"frontmater" is neither a command nor a Module. Commands: check, query, audit, assess. Modules: frontmatter, body-structure';
      // ACT
      const run = mh('frontmater', 'check', '--root', CORPUS_ROOT, '--config', CONFIG);
      // ASSERT
      expect({ code: run.code, stdout: run.stdout }).toEqual(expected);
      expect(run.stderr).toContain(reason);
    });

    it('refuses a Module name with no command, naming the commands it implements', () => {
      // ARRANGE
      const expected = { code: 2, stdout: '' };
      const reason = 'body-structure needs a command: check, query, audit';
      // ACT
      const run = mh('body-structure', '--root', CORPUS_ROOT, '--config', CONFIG);
      // ASSERT
      expect({ code: run.code, stdout: run.stdout }).toEqual(expected);
      expect(run.stderr).toContain(reason);
    });

    it('refuses the retired flag form of a command rather than aliasing it', () => {
      // ARRANGE
      const expected = { code: 2, stdout: '' };
      // ACT
      const run = mh('--check', '--root', CORPUS_ROOT, '--config', CONFIG);
      // ASSERT
      expect({ code: run.code, stdout: run.stdout }).toEqual(expected);
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });
  });
});

describe('edge cases', () => {
  describe('mh', () => {
    it('treats command and Module words as paths and normalises Windows-shaped paths', () => {
      // ARRANGE
      const paths = ['query', 'frontmatter', '.\\docs\\missing.md'];
      const expected = {
        command: 'query',
        batch: true,
        modules: ['frontmatter', 'body-structure'],
        paths,
        config: CONFIG,
        result: {
          results: [
            { governance: 'invisible', path: 'query' },
            { governance: 'invisible', path: 'frontmatter' },
            { governance: 'invisible', path: 'docs/missing.md' },
          ],
        },
      };
      const expectedRun = { code: 0, stdout: `${JSON.stringify(expected, null, 2)}\n`, stderr: '' };
      // ACT
      const actual = mh('--batch', 'query', ...paths, '--config', CONFIG);
      // ASSERT
      expect(actual).toEqual(expectedRun);
    });

    it('preserves the single-path envelope and config refusal byte for byte', () => {
      // ARRANGE
      const config = 'no-such-config.yaml';
      const success = {
        command: 'query',
        modules: ['frontmatter', 'body-structure'],
        path: './README.md',
        config: CONFIG,
        result: { governance: 'invisible', path: 'README.md' },
      };
      const rejection = {
        command: 'query',
        modules: ['frontmatter', 'body-structure'],
        path: 'docs/new.md',
        config,
        result: { error: 'CONFIG_REJECTED', faults: [{ code: 'CONFIG_NOT_FOUND', location: config }] },
      };
      const expected = [
        { code: 0, stdout: `${JSON.stringify(success, null, 2)}\n`, stderr: '' },
        { code: 2, stdout: `${JSON.stringify(rejection, null, 2)}\n`, stderr: '' },
      ];
      // ACT
      const actual = [mh('query', './README.md', '--config', CONFIG), mh('query', 'docs/new.md', '--config', config)];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('writes JSON with two-space indentation and a trailing newline', () => {
      // ARRANGE
      const indented = '\n  "command"';
      const trailing = '}\n';
      // ACT
      const run = mh('query', 'README.md', '--config', CONFIG);
      // ASSERT
      expect(run.stdout).toContain(indented);
      expect(run.stdout.slice(-trailing.length)).toBe(trailing);
    });

    it('echoes path and config exactly as written, and normalises only inside the result', () => {
      // ARRANGE
      const written = './docs/reference/api-limits.md';
      const normalised = 'docs/reference/api-limits.md';
      // ACT
      const run = mh('query', written, '--config', CONFIG);
      const body = JSON.parse(run.stdout);
      // ASSERT
      expect(body.path).toBe(written);
      expect(body.config).toBe(CONFIG);
      expect(body.result.path).toBe(normalised);
    });

    it('never lets a refused directory into the corpus it audits', () => {
      // ARRANGE
      const onlyKeptMd = 1;
      // ACT
      const run = mh('audit', '--root', planted, '--config', plantedConfig);
      const rows = JSON.parse(run.stdout).result.modules[0].rules;
      // ASSERT
      expect(rows[0].won).toBe(onlyKeptMd);
    });

    it('echoes an audit root and config exactly as written, never resolved', () => {
      // ARRANGE
      const written = './fixtures/conformance/frontmatter';
      // ACT
      const run = mh('audit', '--root', written, '--config', CONFIG);
      // ASSERT
      expect(JSON.parse(run.stdout).root).toBe(written);
      expect(JSON.parse(run.stdout).config).toBe(CONFIG);
    });

    it('emits nothing at all on stdout when argv is refused', () => {
      // ARRANGE
      const empty = '';
      // ACT
      const run = mh('check', 'audit');
      // ASSERT
      expect(run.stdout).toBe(empty);
    });
  });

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

  describe('mh --help', () => {
    it('answers where the default command cannot, having opened no config', () => {
      // ARRANGE
      const nothingWrong = 0;
      const cannotReport = 2;
      // ACT
      const help = mhIn(configless, '--help');
      const bare = mhIn(configless);
      // ASSERT
      expect(bare.code).toBe(cannotReport);
      expect(help.code).toBe(nothingWrong);
    });

    it('opens with the very text a refusal puts on stderr, so the two cannot drift', () => {
      // ARRANGE
      const refusedArgv = '--verbose';
      // ACT
      const refusal = mh(refusedArgv).stderr;
      const help = mh('--help').stdout;
      // ASSERT
      expect(refusal.length).toBeGreaterThan(0);
      expect(help.slice(0, refusal.length)).toBe(refusal);
    });

    it('never offers a Module name without a command, which the parser refuses', () => {
      // ARRANGE
      const optionalAfterModule = /\[<module>\]\s+\[check\]/;
      const defaultCommand = 'check';
      // ACT
      const help = mh('--help').stdout;
      const synopsis = help.slice(0, help.indexOf('\n\n'));
      // ASSERT
      expect(synopsis).toContain(defaultCommand);
      expect(synopsis).not.toMatch(optionalAfterModule);
    });

    it('names all four refusals about a Module that add a line after the synopsis', () => {
      // ARRANGE
      const refusals = [
        'an unknown name',
        'a name with no command',
        'a command the named Module does not implement',
        'a command no Module implements',
      ];
      // ACT
      const help = mh('--help').stdout.replaceAll(/\s+/g, ' ');
      // ASSERT
      for (const refusal of refusals) expect(help).toContain(refusal);
    });
  });

  describe('mh <module-key> <command>', () => {
    it('names the scoped Module on a response refusing the config', () => {
      // ARRANGE
      const expected = { code: 2, modules: ['frontmatter'], error: REJECTED };
      // ACT
      const run = mh('frontmatter', 'audit', '--root', CORPUS_ROOT, '--config', 'no-such-config.yaml');
      const body = JSON.parse(run.stdout);
      const actual = { code: run.code, modules: body.modules, error: body.result.error };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('takes the flags before the command as well as after it', () => {
      // ARRANGE
      const expected = { code: 1, modules: ['frontmatter'] };
      // ACT
      const run = mh('--root', CORPUS_ROOT, 'frontmatter', '--config', CONFIG, 'check');
      const actual = { code: run.code, modules: JSON.parse(run.stdout).modules };
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
