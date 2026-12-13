/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HDEP-002-version-ranges.rules';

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

const ranges = ruleSet.rules['dependency-range-form'];
const npmrc = ruleSet.rules['npmrc-save-prefix'];
const pkg = (deps: Record<string, string>) => JSON.stringify({ name: 'x', devDependencies: deps });
const root = (workspaces: unknown) => JSON.stringify({ name: 'root', private: true, workspaces });
const member = (name: string, deps: Record<string, string> = {}) => JSON.stringify({ name, dependencies: deps });

describe('success cases', () => {
  it('passes tilde ranges and exact pins', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'package.json': pkg({ a: '~1.2.3', b: '1.2.3', c: '~7.1.0-beta' }) });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes * for a dependency that names a workspace package', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'package.json': root(['packages/*']),
      'packages/kernel/package.json': member('@scope/kernel'),
      'packages/host/package.json': member('@scope/host', { '@scope/kernel': '*' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes an .npmrc with save-prefix=~', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ '.npmrc': '# harness:begin\nsave-prefix=~\n# harness:end\n' });
    // ACT
    await npmrc.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each(['^1.2.3', '*', 'latest', '>=1', 'github:a/b', 'file:../x'])('fails the range %s', async (range) => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'package.json': pkg({ a: range }) });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HDEP-002 [dependency-range-form])');
  });

  it('fails a caret range and a * for an outside package in a workspace manifest', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'package.json': root(['packages/*']),
      'packages/kernel/package.json': member('@scope/kernel'),
      'packages/host/package.json': member('@scope/host', { '@scope/kernel': '*', left: '*', right: '^1.0.0' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual(['packages/host/package.json', 'packages/host/package.json']);
    expect(messagesOf(violations)).toContain("dependencies.left uses '*'");
    expect(messagesOf(violations)).toContain("dependencies.right uses '^1.0.0'");
  });

  it('fails a missing .npmrc and a caret prefix', async () => {
    // ARRANGE
    const missing = makeCtx({});
    const caret = makeCtx({ '.npmrc': 'save-prefix=^\n' });
    // ACT
    await npmrc.check(missing.ctx);
    await npmrc.check(caret.ctx);
    // ASSERT
    expect(messagesOf([...missing.violations, ...caret.violations])).toContain('(HDEP-002 [npmrc-save-prefix])');
    expect(caret.violations).toHaveLength(1);
  });
});

describe('edge cases', () => {
  it('skips files the config exempts for HDEP-002', async () => {
    // ARRANGE
    const config = JSON.stringify({ adrExemptions: { 'HDEP-002': ['package.json', '.npmrc'] } });
    const { ctx, violations } = makeCtx({ 'harness.config.json': config, 'package.json': pkg({ a: '^1.0.0' }) });
    // ACT
    await ranges.check(ctx);
    await npmrc.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('reads the workspaces of the object form and skips a negated folder', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'package.json': root({ packages: ['libs/*', '!libs/old'] }),
      'libs/a/package.json': member('a', { left: '^1.0.0' }),
      'libs/old/package.json': member('old', { left: '^1.0.0' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual(['libs/a/package.json']);
  });

  it('ignores a manifest that no workspace names and a workspace folder with no manifest', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({
      'package.json': root(['packages/*', 'missing']),
      'tools/package.json': member('tools', { left: '^1.0.0' }),
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('skips a workspace manifest the config exempts and reports invalid JSON in another', async () => {
    // ARRANGE
    const config = JSON.stringify({ adrExemptions: { 'HDEP-002': ['packages/a/package.json'] } });
    const { ctx, violations } = makeCtx({
      'harness.config.json': config,
      'package.json': root(['packages/*']),
      'packages/a/package.json': member('a', { left: '^1.0.0' }),
      'packages/b/package.json': '{ nope',
    });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(violations.map((reported) => reported.file)).toEqual(['packages/b/package.json']);
    expect(messagesOf(violations)).toMatch(/not valid JSON/);
  });

  it('reports invalid package.json JSON', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'package.json': '{ nope' });
    // ACT
    await ranges.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toMatch(/not valid JSON/);
  });
});
