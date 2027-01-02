import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CONFIG = 'fixtures/conformance/frontmatter/hancrafted.config.yaml';

const USAGE_LEAD = 'usage: hancrafted markdown';

const entry = resolve('../cli/src/main.ts');

let canaryRoot = '';

function mh(...args: readonly string[]): { stdout: string; stderr: string; code: number | null } {
  const run = spawnSync(process.execPath, [entry, 'markdown', ...args], { encoding: 'utf8' });
  return { stdout: run.stdout, stderr: run.stderr, code: run.status };
}

function mhIn(cwd: string, ...args: readonly string[]): { stdout: string; stderr: string; code: number | null } {
  const run = spawnSync(process.execPath, [entry, 'markdown', ...args], { encoding: 'utf8', cwd });
  return { stdout: run.stdout, stderr: run.stderr, code: run.status };
}

beforeAll(() => {
  canaryRoot = mkdtempSync(join(tmpdir(), 'mh-canary-'));
  mkdirSync(join(canaryRoot, 'docs'), { recursive: true });
  writeFileSync(join(canaryRoot, 'docs', 'a.md'), '---\ntype: note\n---\n');
  writeFileSync(join(canaryRoot, 'docs', 'b.md'), '---\ntype: note\n---\n');
  writeFileSync(join(canaryRoot, 'docs', 'c.md'), '---\ntype: note\n---\n');
});

afterAll(() => {
  rmSync(canaryRoot, { recursive: true, force: true });
});

const linesAbout = (config: string, count: number): unknown =>
  expect.stringMatching(new RegExp(`^(?:${config}:\\d+: \\S.*\\n){${count}}$`));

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
        'markdown:',
        '  frontmatter:',
        '    rules:',
        '      - ruleId: metadata',
        '        folders: [docs/candidates/]',
        '        intent: Every candidate names its type.',
        '        fields:',
        '          type: { presence: required }',
        '      - ruleId: front-only',
        '        folders: [docs/front/]',
        '        exclude:',
        '          - { folders: [docs/front/], fileNames: [excluded.md] }',
        '        intent: Frontmatter only.',
        '        fields:',
        '          title: { presence: required }',
        '  bodyStructure:',
        '    rules:',
        '      - { ruleId: guide, folders: [docs/candidates/], documentTypes: [guide], intent: Guide heading., headings: [{ purpose: heading, level: 1 }] }',
        '      - { ruleId: report, folders: [docs/candidates/], documentTypes: [report], intent: Report heading., headings: [{ purpose: heading, level: 2 }] }',
        '      - { ruleId: fallback, folders: [docs/candidates/], intent: Fallback heading., headings: [{ purpose: heading, level: 1 }] }',
        '      - { ruleId: shadowed, folders: [docs/candidates/], intent: Shadowed heading., headings: [{ purpose: heading, level: 1 }] }',
        '      - { ruleId: body-only, folders: [docs/body/], intent: Body only., headings: [{ purpose: heading, level: 2 }] }',
        '',
      ].join('\n');
      const configPath = join(canaryRoot, 'hancrafted.config.yaml');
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
        config: 'hancrafted.config.yaml',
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
                  requirements: { documentTypes: ['guide'], headings: [{ purpose: 'heading', level: 1 }] },
                },
                {
                  module: 'body-structure',
                  rule: { ruleId: 'report', intent: 'Report heading.' },
                  requirements: { documentTypes: ['report'], headings: [{ purpose: 'heading', level: 2 }] },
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
  });
});

describe('failure cases', () => {
  describe('mh', () => {
    it('preserves ordered config faults in one batch rejection', () => {
      // ARRANGE
      const config = 'fixtures/conformance/rejected-config/frontmatter__fault-order/hancrafted.config.yaml';
      const envelope = {
        command: 'query',
        batch: true,
        modules: ['body-structure'],
        paths: ['docs/new.md', 'docs/other.md'],
        config,
        result: {
          error: 'CONFIG_REJECTED',
          faults: [
            { code: 'CONFIG_UNRECOGNISED_KEY', location: 'markdown.not-a-module' },
            { code: 'CONFIG_UNRECOGNISED_KEY', location: 'markdown.frontmatter.not-a-section-key' },
            { code: 'CONFIG_DUPLICATE_RULE_ID', location: 'markdown.frontmatter.rules[1].ruleId' },
            { code: 'CONFIG_EMPTY_INTENT', location: 'markdown.frontmatter.rules[0].intent' },
            { code: 'CONFIG_MISSING_PATTERN_INTENT', location: 'markdown.frontmatter.rules[1].fields.slug' },
          ],
        },
      };
      const expected = { code: 2, stdout: `${JSON.stringify(envelope, null, 2)}\n`, stderr: linesAbout(config, 5) };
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
      const expected = { code: 2, stdout: `${JSON.stringify(envelope, null, 2)}\n`, stderr: linesAbout(config, 1) };
      // ACT
      const run = mh('query', '--batch', 'docs/new.md', '--config', config);
      // ASSERT
      expect(run).toEqual(expected);
    });

    it.each([
      { args: ['query', '--batch'] },
      { args: ['query', 'one.md', 'two.md'] },
      { args: ['query', '--batch', '--batch', 'one.md'] },
      { args: ['check', '--batch'] },
      { args: ['audit', '--batch'] },
      { args: ['assess', '--batch', 'one.md'] },
      { args: ['--help', '--batch'] },
      { args: ['query', '--batch', 'one.md', '--root', '.', '--config', 'hancrafted.config.yaml'] },
      { args: ['query', '--batch', 'one.md', '--now', '2026-01-01T00:00:00Z'] },
      { args: ['query', '--batch', 'one.md', '--unknown'] },
      { args: ['--batch'] },
    ])('refuses an invalid batch invocation without a partial answer: $args', ({ args }) => {
      // ARRANGE
      const expected = { code: 2, stdout: '', lead: USAGE_LEAD };
      // ACT
      const run = mh(...args);
      const actual = { code: run.code, stdout: run.stdout, lead: run.stderr.slice(0, USAGE_LEAD.length) };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it.each([
      { args: ['check', '--intents'] },
      { args: ['audit', '--intents'] },
      { args: ['assess', '--intents', 'one.md'] },
      { args: ['--help', '--intents'] },
      { args: ['query', '--intents', '--intents', 'one.md'] },
      { args: ['query', '--intents'] },
      { args: ['query', '--intents', 'one.md', '--root', '.', '--config', 'hancrafted.config.yaml'] },
    ])('refuses --intents outside query, repeated or misused: $args', ({ args }) => {
      // ARRANGE
      const expected = { code: 2, stdout: '', lead: USAGE_LEAD };
      // ACT
      const run = mh(...args);
      const actual = { code: run.code, stdout: run.stdout, lead: run.stderr.slice(0, USAGE_LEAD.length) };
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
      const config = 'fixtures/conformance/rejected-config/body-structure__invalid-purpose/hancrafted.config.yaml';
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
      const config = 'fixtures/conformance/rejected-config/body-structure__invalid-purpose/hancrafted.config.yaml';
      const expected = {
        command: 'query',
        batch: true,
        modules: ['frontmatter'],
        paths: ['docs/new.md'],
        config,
        result: {
          error: 'CONFIG_REJECTED',
          faults: [{ code: 'CONFIG_INVALID_VALUE', location: 'markdown.bodyStructure.rules[0].headings[0].purpose' }],
        },
      };
      const expectedRun = { code: 2, stdout: `${JSON.stringify(expected, null, 2)}\n`, stderr: linesAbout(config, 1) };
      // ACT
      const run = mh('frontmatter', 'query', '--batch', 'docs/new.md', '--config', config);
      // ASSERT
      expect(run).toEqual(expectedRun);
    });

    it('rejects malformed YAML with its batch question on stdout', () => {
      // ARRANGE
      const config = 'fixtures/conformance/rejected-config/file__config-not-yaml/hancrafted.config.yaml';
      const expected = {
        command: 'query',
        batch: true,
        modules: ['frontmatter', 'body-structure'],
        paths: ['docs/new.md'],
        config,
        result: { error: 'CONFIG_REJECTED', faults: [{ code: 'CONFIG_NOT_YAML', location: config }] },
      };
      const expectedRun = { code: 2, stdout: `${JSON.stringify(expected, null, 2)}\n`, stderr: linesAbout(config, 1) };
      // ACT
      const run = mh('query', 'docs/new.md', '--config', config, '--batch');
      // ASSERT
      expect(run).toEqual(expectedRun);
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
  });
});
