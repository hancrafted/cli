import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
const archgate = join(root, 'node_modules', '.bin', 'archgate');
const rulesFile = join(root, 'packages/adr/packs/adrs/HCODE-003-comments.rules.ts');
const batchSize = 60;
const sampleSizes = { js: 700, ts: 400, src: 300 };

const scratch = mkdtempSync(join(tmpdir(), 'u3i-ast-'));
const lexerFile = join(scratch, 'lexer.ts');
writeFileSync(lexerFile, `${readFileSync(rulesFile, 'utf8')}\nexport { scanScript };\n`);
const { scanScript } = await import(lexerFile);

function walk(folder, keep, out = []) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '.git' && entry.name !== 'dist' && entry.name !== '.cache') walk(path, keep, out);
    } else if (keep(path) && statSync(path).size < 200000) out.push(path);
  }
  return out;
}

const spread = (list, count) => {
  const step = Math.max(1, Math.floor(list.length / count));
  return list.filter((_, index) => index % step === 0).slice(0, count);
};
const isTs = (path) => /\.(?:ts|mts)$/.test(path) && !/\.d\.[cm]?ts$/.test(path);
const modules = join(root, 'node_modules');
const files = [
  ...walk(modules, isTs),
  ...spread(walk(modules, (path) => /\.(?:js|mjs|cjs)$/.test(path)), sampleSizes.js),
  ...spread(walk(join(root, 'packages'), (path) => isTs(path) && !path.includes('node_modules')), sampleSizes.src),
];

const probeRule = `/// <reference path="../rules.d.ts" />
export default {
  rules: {
    'ast-probe': {
      description: 'probe',
      severity: 'error',
      async check(ctx) {
        for (const file of await ctx.glob('src/**/*')) {
          const lang = /\\.(?:tsx?|mts|cts)$/.test(file) ? 'typescript' : 'javascript';
          try {
            const tree = await ctx.ast(file, lang, { comments: true });
            const tokens = (tree.comments ?? []).map((c) => [c.type === 'block' ? 1 : 0, c.loc.start.line, c.loc.start.column, c.loc.end.line, c.loc.end.column]);
            ctx.report.violation({ message: JSON.stringify({ ok: true, tokens }), file });
          } catch (error) {
            ctx.report.violation({ message: JSON.stringify({ ok: false, error: String(error.message).slice(0, 120) }), file });
          }
        }
      },
    },
  },
} satisfies RuleSet;
`;

const probeAdr = `---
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

### 1. x (📜 Rule: \`ast-probe\`)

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

const results = [];
for (let start = 0; start < files.length; start += batchSize) {
  const batch = files.slice(start, start + batchSize);
  const folder = join(scratch, `batch-${start}`);
  mkdirSync(join(folder, 'src'), { recursive: true });
  mkdirSync(join(folder, '.archgate', 'adrs'), { recursive: true });
  cpSync(join(root, 'packages/adr/packs/rules.d.ts'), join(folder, '.archgate', 'rules.d.ts'));
  writeFileSync(join(folder, '.archgate', 'config.json'), '{"domains":{"probe":"PRB"}}\n');
  writeFileSync(join(folder, '.archgate/adrs/PRB-001-probe.md'), probeAdr);
  writeFileSync(join(folder, '.archgate/adrs/PRB-001-probe.rules.ts'), probeRule);
  writeFileSync(join(folder, '.archgate/adrs/PRB-001-probe.rules.test.ts'), 'export {};\n');
  batch.forEach((file, index) => cpSync(file, join(folder, 'src', `f${index}${extname(file)}`)));
  const run = spawnSync(archgate, ['check', '--output', 'json'], { cwd: folder, encoding: 'utf8', maxBuffer: 1 << 28 });
  const violations = JSON.parse(run.stdout).results[0]?.violations ?? [];
  const byName = new Map(violations.map((violation) => [violation.file, JSON.parse(violation.message)]));
  batch.forEach((file, index) => {
    const name = `src/f${index}${extname(file)}`;
    const source = readFileSync(join(folder, name), 'utf8');
    const lineStarts = [0];
    for (let at = 0; at < source.length; at++) if (source[at] === '\n') lineStarts.push(at + 1);
    const offsetOf = (line, column) => lineStarts[line - 1] + column;
    const probe = byName.get(name);
    const ours = scanScript(source, /\.[jt]sx$/.test(file)).map((comment) => [comment.block ? 1 : 0, comment.start, comment.end]);
    const theirs = probe?.ok
      ? probe.tokens.map(([block, startLine, startColumn, endLine, endColumn]) => [
          block,
          offsetOf(startLine, startColumn),
          offsetOf(endLine, endColumn),
        ])
      : null;
    results.push({ file, ours, theirs, error: probe?.ok ? undefined : probe?.error });
  });
}

const parsed = results.filter((result) => result.theirs !== null);
const differing = parsed.filter((result) => JSON.stringify(result.ours) !== JSON.stringify(result.theirs));
const startsOf = (list) => new Set(list.map((token) => token[1]));
const archgateExtra = differing.filter((result) => result.theirs.some((token) => !startsOf(result.ours).has(token[1])));
const archgateMissed = differing.filter((result) => result.ours.some((token) => !startsOf(result.theirs).has(token[1])));
console.log(
  JSON.stringify({
    files: results.length,
    archgateFailedToParse: results.length - parsed.length,
    identical: parsed.length - differing.length,
    differing: differing.length,
    filesWhereArchgateReadsExtraComments: archgateExtra.length,
    filesWhereArchgateMissesComments: archgateMissed.length,
    mostMissed: archgateMissed
      .map((result) => ({ file: result.file, lexer: result.ours.length, archgate: result.theirs.length }))
      .sort((a, b) => b.lexer - b.archgate - (a.lexer - a.archgate))
      .slice(0, 3),
  }),
);
rmSync(scratch, { recursive: true, force: true });
