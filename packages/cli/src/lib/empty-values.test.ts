import { createConfig } from '@hancrafted/config';
import type { ConfigKey, FsRead } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';

import { SECTIONS } from './compose.impure.ts';

const EVERY_KEY = `
hancraftedVersion: 0.4.0
project:
  baseBranch: main
  documentFiles: [a.md]
  documentFolders: [docs/]
  zones: { shop: { files: [src/**], mayImport: [shop], mayUseNode: true, pure: true } }
exitCodes: { succeeded: 0, helpShown: 0, answeredNo: 1, invalidCall: 2, environmentFailed: 3, interrupted: 130, terminated: 143 }
adr: { packs: [hmod] }
evals: { suiteFolders: [evals/skills/], sharedFolder: evals/shared/ }
init: { integrations: [knip], lintRules: [max-depth], ciBinary: { command: npm run build, path: dist/app } }
slots: { enabled: true }
verify:
  gitHooks: { pre-commit: commit, pre-push: push }
  testBudgetMilliseconds: 10
  build: { script: build, inputFiles: [src/**] }
  mutation: { minScorePercent: 10, timeBudgetSeconds: 10 }
  steps:
    own:
      command: sh
      args: [a]
      lane: docs
      runsIn: [{ plan: all, phase: 1, args: [b] }]
      outputFiles: [dist/app]
      showOutput: true
markdown:
  frontmatter:
    staleInstruction: Read the page again
    rules:
      - ruleId: page
        intent: Every page says what it is
        folders: [docs/]
        fileNames: [a.md]
        exclude: [{ folders: [docs/old/], fileNames: [b.md] }]
        fields: { type: { presence: required, allowed: [{ value: page }] }, stale_after: { presence: required } }
  bodyStructure:
    rules:
      - ruleId: body
        intent: Every page has a title
        folders: [docs/]
        fileNames: [a.md]
        documentTypes: [page]
        exclude: [{ folders: [docs/old/] }]
        unknownHeadings: forbidden
        headings: [{ purpose: heading, level: 1, pattern: Shop, presence: required, intent: The title }]
      - { ruleId: flat, intent: No page is deep, folders: [docs/], maxLevel: 3 }
  indexes: { descriptionFile: index.md, folders: { docs/: { entryFields: [type] } } }
`;
const INDEXED_FOLDER: ConfigKey = ['markdown', 'indexes', 'folders', 'docs/'];

function keysIn(value: unknown, key: ConfigKey = []): ConfigKey[] {
  if (typeof value !== 'object' || value === null) return [key];
  const below = Object.entries(value).flatMap(([name, held]) =>
    keysIn(held, [...key, Array.isArray(value) ? Number(name) : name]),
  );
  return [key, ...below];
}

function withoutValueAt(value: unknown, [part, ...below]: ConfigKey): unknown {
  if (part === undefined) return null;
  const held = (value as Record<string | number, unknown>)[part];
  const changed = withoutValueAt(held, below);
  return Array.isArray(value)
    ? value.map((item: unknown, index) => (index === part ? changed : item))
    : { ...(value as object), [part]: changed };
}

const readingOf = (text: string) =>
  createConfig(SECTIONS).read(undefined, async (): Promise<FsRead> => ({ kind: 'text', text }));

describe('success cases', () => {
  it('accepts a config that names every key', async () => {
    // ARRANGE
    const text = EVERY_KEY;
    // ACT
    const actual = await readingOf(text);
    // ASSERT
    expect(actual.kind === 'refused' ? actual.lines : []).toEqual([]);
  });
});

describe('failure cases', () => {
  it('refuses each key without a value, except an indexed folder without settings', async () => {
    // ARRANGE
    const config: unknown = parse(EVERY_KEY);
    const keys = keysIn(config);
    // ACT
    const readings = await Promise.all(keys.map((key) => readingOf(stringify(withoutValueAt(config, key)))));
    // ASSERT
    const accepted = keys.filter((_, index) => readings[index].kind === 'resolved').map((key) => key.join('.'));
    expect(accepted).toEqual([INDEXED_FOLDER.join('.')]);
  });
});

describe('edge cases', () => {
  it('accepts an indexed folder without settings', async () => {
    // ARRANGE
    const text = stringify(withoutValueAt(parse(EVERY_KEY), INDEXED_FOLDER));
    // ACT
    const actual = await readingOf(text);
    // ASSERT
    expect(actual.kind).toBe('resolved');
  });
});
