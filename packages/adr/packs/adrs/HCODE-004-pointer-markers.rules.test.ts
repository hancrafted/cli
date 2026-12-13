/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-004-pointer-markers.rules';

interface Reported {
  message: string;
  file?: string;
  line?: number;
}

function globToRegExp(pattern: string): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (pattern.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 2;
    } else if (pattern.startsWith('**', i)) {
      source += '.*';
      i += 1;
    } else if (ch === '*') source += '[^/]*';
    else if (ch === '{') source += '(?:';
    else if (ch === '}') source += ')';
    else if (ch === ',') source += '|';
    else source += ch.replace(/[.+?^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`);
}

function makeCtx(files: Record<string, string>) {
  const violations: Reported[] = [];
  const paths = Object.keys(files);
  const ctx = {
    projectRoot: '/repo',
    scopedFiles: paths,
    changedFiles: [],
    async glob(pattern: string) {
      const re = globToRegExp(pattern);
      return paths.filter((path) => re.test(path));
    },
    async readFile(path: string) {
      if (path in files) return files[path];
      throw new Error(`ENOENT: ${path}`);
    },
    async readJSON(path: string) {
      if (path in files) return JSON.parse(files[path]);
      throw new Error(`ENOENT: ${path}`);
    },
    async grep(path: string, pattern: RegExp) {
      const lines = (files[path] ?? '').split('\n');
      return lines.flatMap((content, index) =>
        pattern.test(content) ? [{ file: path, line: index + 1, column: 1, content }] : [],
      );
    },
    report: {
      violation: (reported: Reported) => violations.push(reported),
      warning: () => undefined,
      info: () => undefined,
    },
  } as unknown as RuleContext;
  return { ctx, violations };
}

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['pointer-targets'];
const ADR = '---\nid: HCODE-004\n---\n\n## Decision\n\n### 1. Shape\n\n1. One.\n2. Two.\n\n## References\n';
const BASE = {
  'harness.config.json': JSON.stringify({ sourceGlobs: ['src/**/*.ts'] }),
  '.archgate/adrs/HCODE-004-pointer-markers.md': ADR,
  'docs/decision-records/0001-choice.md': '# Choice\n',
  'docs/guide.md': '# Guide\n\n## How It Deploys\n',
  'docs/research/source.md': '# Source\n',
};

const withSource = (source: string, path = 'src/a.ts', globs = ['src/**/*.ts']) => ({
  ...BASE,
  'harness.config.json': JSON.stringify({ sourceGlobs: globs }),
  [path]: source,
});

describe('success cases', () => {
  it.each([
    'decision: HCODE-004 §1',
    'decision: HCODE-004 §1.2',
    'decision: docs/decision-records/0001-choice.md',
    'spec: docs/guide.md#how-it-deploys',
    'evidence: docs/research/source.md',
    'debt: docs/research/source.md',
  ])('passes a resolvable %s', async (pointer) => {
    // ARRANGE
    const { ctx, violations } = makeCtx(withSource(`// ${pointer}\nexport const a = 1;\n`));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['a missing anchor', 'decision: HCODE-004 §9', /has no Decision §9/],
    ['a missing item', 'decision: HCODE-004 §1.7', /has no Decision §1.7/],
    ['an unknown ADR', 'decision: HXYZ-001 §1', /no ADR HXYZ-001/],
    ['a missing heading', 'spec: docs/guide.md#nowhere', /has no heading #nowhere/],
    ['a missing file', 'evidence: docs/research/gone.md', /does not exist/],
    ['an external URL', 'evidence: https://example.test/page', /external URL/],
    ['a missing debt record', 'debt: docs/research/gone.md', /does not exist/],
    ['a debt URL', 'debt: https://example.test/issues/1', /point at it with debt:/],
    ['a debt with two paths', 'debt: docs/research/source.md docs/guide.md', /takes one repo-relative path/],
  ])('fails %s', async (_label, pointer, expected) => {
    // ARRANGE
    const { ctx, violations } = makeCtx(withSource(`// ${pointer}\nexport const a = 1;\n`));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toMatch(expected);
  });
});

describe('edge cases', () => {
  it('judges a pointer in a workspace layout the same way', async () => {
    // ARRANGE
    const path = 'packages/verify/src/plan/plans.pure.ts';
    const globs = ['packages/*/src/**/*.ts'];
    const good = makeCtx(withSource('// debt: docs/research/source.md\nexport const a = 1;\n', path, globs));
    const bad = makeCtx(withSource('// debt: docs/research/gone.md\nexport const a = 1;\n', path, globs));
    // ACT
    await rule.check(good.ctx);
    await rule.check(bad.ctx);
    // ASSERT
    expect([good.violations.length, bad.violations.length]).toEqual([0, 1]);
  });

  it('fails a pointer with a blank line under it', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx(withSource('// decision: HCODE-004 §1\n\nexport const a = 1;\n'));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toMatch(/directly above the code/);
  });

  it('rejects a path that leaves the repository', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx(withSource('// evidence: ../outside.md\nexport const a = 1;\n'));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HCODE-004 [pointer-targets])');
  });
});
