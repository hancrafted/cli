import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { sourceTreeRoot } from '@hancrafted/host';
import { afterEach, describe, expect, it } from 'vitest';

import { fakeRuleContext, globToRegExp } from '../../packs/rule-context.testing.ts';

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const PROBE_ADR = `---
type: adr
id: PRB-001
title: "Probe"
domain: probe
rules: true
files: ["src/**/*"]
paths: []
description: "probe"
---

# Probe

## Context

x

## Decision

### 1. x (📜 Rule: \`glob-probe\`)

1. x

## Do's and Don'ts

### Do's

1. **DO** x. (Decision 1)

### Don'ts

1. **DON'T** x. (Decision 1)

## Consequences

x

## Compliance and Enforcement

x

## References

x
`;

const PATTERNS = [
  './src/*.ts',
  './src/**/*.ts',
  'src/**/*.ts',
  'src/**/*.{ts,tsx}',
  'src/*.ts',
  'src/**',
  '**/*.md',
  '*.md',
  '.archgate/adrs/*.md',
  '.archgate/adrs/**',
  'packages/*/package.json',
  'src/?.ts',
  'src/deep/**/*.ts',
  '.claude/rules/*.md',
  'src/a.ts',
  '**/a.ts',
];

const PROBE_RULES = `/// <reference path="../rules.d.ts" />
export default {
  rules: {
    'glob-probe': {
      description: 'probe',
      severity: 'error',
      async check(ctx) {
        for (const pattern of ${JSON.stringify(PATTERNS)}) {
          ctx.report.violation({ message: JSON.stringify({ pattern, files: await ctx.glob(pattern) }) });
        }
        ctx.report.violation({ message: JSON.stringify({ yaml: await ctx.readYAML('flow.yaml') }) });
      },
    },
  },
} satisfies RuleSet;
`;

const FLOW_YAML = '{"packages": ["packages/*"], "catalog": {"a": "~1.0.0"}}\n';

const FILES: Record<string, string> = {
  'src/a.ts': 'export const a = 1;\n',
  'src/a.d.ts': 'export {};\n',
  'src/deep/b.ts': 'export {};\n',
  'src/deep/deeper/c.tsx': 'export {};\n',
  'README.md': '# readme\n',
  '.claude/rules/x.md': 'x\n',
  'package.json': '{}\n',
  'flow.yaml': FLOW_YAML,
  'packages/a/package.json': '{}\n',
  'packages/b/package.json': '{}\n',
  '.archgate/config.json': '{"domains":{"probe":"PRB"}}\n',
  '.archgate/adrs/PRB-001-probe.md': PROBE_ADR,
  '.archgate/adrs/PRB-001-probe.rules.ts': PROBE_RULES,
  '.archgate/adrs/PRB-001-probe.rules.test.ts': 'export {};\n',
};

interface Probe {
  readonly globs: Map<string, string[]>;
  readonly yaml: unknown;
}

function archgateProbe(files: Record<string, string>): Probe {
  const root = mkdtempSync(join(tmpdir(), 'rule-context-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  execFileSync('git', ['init', '-q'], { cwd: root });
  const binary = join(sourceTreeRoot(), 'node_modules', '.bin', 'archgate');
  let stdout: string;
  try {
    stdout = execFileSync(binary, ['check', '--output', 'json'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, CI: 'true' },
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch (error) {
    stdout = (error as { stdout: string }).stdout;
  }
  const report = JSON.parse(stdout) as { results: { violations: { message: string }[] }[] };
  const probes = report.results[0].violations.map((violation) => JSON.parse(violation.message));
  const globs = probes.filter((probe: { pattern?: string }) => probe.pattern !== undefined);
  return {
    globs: new Map(globs.map((probe: { pattern: string; files: string[] }) => [probe.pattern, probe.files.sort()])),
    yaml: probes.find((probe: { yaml?: unknown }) => probe.yaml !== undefined)?.yaml,
  };
}

describe('success cases', () => {
  describe('glob', () => {
    it.each([
      ['src/*.ts', 'src/a.ts', true],
      ['src/*.ts', 'src/deep/a.ts', false],
      ['src/**/*.ts', 'src/a.ts', true],
      ['src/**/*.ts', 'src/deep/deeper/a.ts', true],
      ['src/**', 'src/deep/a.ts', true],
      ['src/*.{ts,tsx}', 'src/a.tsx', true],
      ['src/*.{ts,tsx}', 'src/a.js', false],
      ['src/?.ts', 'src/a.ts', true],
      ['src/?.ts', 'src/ab.ts', false],
      ['src/a.ts', 'src/aXts', false],
    ])('%s against %s is %s', (pattern, path, expected) => {
      // ARRANGE
      const matcher = globToRegExp(pattern);
      // ACT
      const actual = matcher.test(path);
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('lists the paths a pattern matches, symlinks included', async () => {
      // ARRANGE
      const { ctx } = fakeRuleContext({ 'a/x.md': '', 'a/y.txt': '' }, { symlinks: ['a/link.md'] });
      // ACT
      const actual = await ctx.glob('a/*.md');
      // ASSERT
      expect(actual).toEqual(['a/x.md', 'a/link.md']);
    });
  });

  describe('files', () => {
    it('reads text and parses JSON', async () => {
      // ARRANGE
      const { ctx } = fakeRuleContext({ 'a.txt': 'hello', 'b.json': '{"k":1}' });
      // ACT
      const actual = [await ctx.readFile('a.txt'), await ctx.readJSON('b.json')];
      // ASSERT
      expect(actual).toEqual(['hello', { k: 1 }]);
    });

    it('reads a YAML file written in flow style, with no frontmatter', async () => {
      // ARRANGE
      const { ctx } = fakeRuleContext({ 'w.yaml': '{"packages": ["a/*"]}' });
      // ACT
      const actual = await ctx.readYAML('w.yaml');
      // ASSERT
      expect(actual).toEqual({ frontmatter: null, content: { packages: ['a/*'] } });
    });

    it('finds the lines that match, one-based', async () => {
      // ARRANGE
      const { ctx } = fakeRuleContext({ 'a.ts': 'x\nfoo bar\nfoo' });
      // ACT
      const actual = await ctx.grep('a.ts', /foo/);
      // ASSERT
      expect(actual).toEqual([
        { file: 'a.ts', line: 2, column: 1, content: 'foo bar' },
        { file: 'a.ts', line: 3, column: 1, content: 'foo' },
      ]);
    });

    it('greps every file a glob names', async () => {
      // ARRANGE
      const { ctx } = fakeRuleContext({ 'a/1.ts': 'hit', 'a/2.ts': 'miss', 'b/3.ts': 'hit' });
      // ACT
      const actual = (await ctx.grepFiles(/hit/, 'a/*.ts')).map((match) => match.file);
      // ASSERT
      expect(actual).toEqual(['a/1.ts']);
    });
  });

  describe('report', () => {
    it('collects violations, warnings and infos apart', () => {
      // ARRANGE
      const { ctx, violations, warnings, infos } = fakeRuleContext({});
      // ACT
      ctx.report.violation({ message: 'v' });
      ctx.report.warning({ message: 'w' });
      ctx.report.info({ message: 'i' });
      // ASSERT
      expect([violations, warnings, infos]).toEqual([[{ message: 'v' }], [{ message: 'w' }], [{ message: 'i' }]]);
    });
  });
});

describe('failure cases', () => {
  it('rejects reading a file that is not there', async () => {
    // ARRANGE
    const { ctx } = fakeRuleContext({});
    // ACT
    const actual = ctx.readFile('missing.txt');
    // ASSERT
    await expect(actual).rejects.toThrow('ENOENT: missing.txt');
  });

  it('rejects reading a symlink, as archgate does not follow it', async () => {
    // ARRANGE
    const { ctx } = fakeRuleContext({}, { symlinks: ['a/link.md'] });
    // ACT
    const actual = ctx.readFile('a/link.md');
    // ASSERT
    await expect(actual).rejects.toThrow('ELOOP: not followed: a/link.md');
  });

  it('rejects JSON that does not parse', async () => {
    // ARRANGE
    const { ctx } = fakeRuleContext({ 'bad.json': '{' });
    // ACT
    const actual = ctx.readJSON('bad.json');
    // ASSERT
    await expect(actual).rejects.toThrow(SyntaxError);
  });

  it('rejects readYAML on a markdown file, which it does not simulate', async () => {
    // ARRANGE
    const { ctx } = fakeRuleContext({ 'a.md': '---\nk: 1\n---\n' });
    // ACT
    const actual = ctx.readYAML('a.md');
    // ASSERT
    await expect(actual).rejects.toThrow('only for .yml and .yaml files');
  });

  it.each(['ast', 'readTOML'] as const)('names ctx.%s when a rule calls what it does not simulate', async (name) => {
    // ARRANGE
    const { ctx } = fakeRuleContext({});
    const call = (ctx[name] as (...args: unknown[]) => Promise<unknown>).bind(ctx);
    // ACT
    const actual = call('a.ts', 'typescript');
    // ASSERT
    await expect(actual).rejects.toThrow(`fakeRuleContext does not simulate ctx.${name}`);
  });
});

describe('edge cases', () => {
  it('reports no base revision for any file', async () => {
    // ARRANGE
    const { ctx } = fakeRuleContext({ 'a.ts': 'x' });
    // ACT
    const actual = await ctx.fileAtBase('a.ts');
    // ASSERT
    expect(actual).toBeNull();
  });

  it('matches every pattern the way archgate lists them', async () => {
    // ARRANGE
    const { ctx } = fakeRuleContext(FILES);
    const real = archgateProbe(FILES).globs;
    // ACT
    const ours = new Map(
      await Promise.all(PATTERNS.map(async (pattern) => [pattern, (await ctx.glob(pattern)).sort()] as const)),
    );
    // ASSERT
    expect(ours).toEqual(real);
  });

  it('reads a YAML file written in flow style the way archgate does', async () => {
    // ARRANGE
    const { ctx } = fakeRuleContext(FILES);
    const real = archgateProbe(FILES).yaml;
    // ACT
    const ours = await ctx.readYAML('flow.yaml');
    // ASSERT
    expect(ours).toEqual(real);
  });
});
