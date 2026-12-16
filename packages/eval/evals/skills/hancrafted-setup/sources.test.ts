import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.join(import.meta.dirname, '../../../../..');
const SKILL_FOLDER = path.join(REPO_ROOT, 'packages/eval/skills/hancrafted-setup');
const KNOWLEDGE_FILE = path.join(REPO_ROOT, '.audit/u6-setup-knowledge.md');
const SOURCES_FILE = 'references/sources.md';
const USAGE_FILES: Readonly<Record<string, string>> = {
  init: 'packages/init/src/command/help.pure.ts',
  update: 'packages/init/src/update/help.pure.ts',
};
const FRAME_HEADINGS = ['Entry shape', 'Entries'];
const KNOWLEDGE_ROW = /^\| (K\d{2}) \| (.+) \| (compiled|superseded by (K\d{2})|cli repo only) \|$/;
const CODE_ROW = /^\| (C\d{2}) \| `([^`]+)` \|/;
const CITED_KEY = /\b[KC]\d{2}\b/g;
const COMMAND_SPAN = /`hancrafted (init|update)\b([^`]*)`/g;
const FLAG_NAME = /--([a-z][a-z-]*)/g;

interface KnowledgeRow {
  readonly key: string;
  readonly heading: string;
  readonly use: string;
  readonly replacedBy: string | undefined;
}

interface Sources {
  readonly knowledge: readonly KnowledgeRow[];
  readonly code: readonly { readonly key: string; readonly file: string }[];
}

const knowledgeHeadings = (text: string): string[] =>
  text
    .split('\n')
    .flatMap((line) => /^#{2,3} (.+)$/.exec(line)?.[1] ?? [])
    .filter((heading) => !FRAME_HEADINGS.includes(heading));

const sourcesOf = (text: string): Sources => {
  const lines = text.split('\n');
  const knowledge = lines.flatMap((line) => {
    const match = KNOWLEDGE_ROW.exec(line);
    return match === null
      ? []
      : [{ key: match[1] ?? '', heading: match[2] ?? '', use: match[3] ?? '', replacedBy: match[4] }];
  });
  const code = lines.flatMap((line) => {
    const match = CODE_ROW.exec(line);
    return match === null ? [] : [{ key: match[1] ?? '', file: match[2] ?? '' }];
  });
  return { knowledge, code };
};

const citedKeys = (texts: readonly string[]): Set<string> =>
  new Set(texts.flatMap((text) => text.match(CITED_KEY) ?? []));

const sourceFailures = (sources: Sources, headings: readonly string[], cited: ReadonlySet<string>): string[] => {
  const keys = new Set([...sources.knowledge.map(({ key }) => key), ...sources.code.map(({ key }) => key)]);
  const listed = sources.knowledge.map(({ heading }) => heading);
  return [
    ...headings.filter((heading) => !listed.includes(heading)).map((heading) => `no key for entry "${heading}"`),
    ...listed.filter((heading) => !headings.includes(heading)).map((heading) => `no entry "${heading}"`),
    ...[...cited].filter((key) => !keys.has(key)).map((key) => `${key} is cited but not listed`),
    ...sources.knowledge
      .filter(({ use, key }) => use === 'compiled' && !cited.has(key))
      .map(({ key }) => `${key} is compiled but cited nowhere`),
    ...sources.knowledge
      .filter(({ replacedBy }) => replacedBy !== undefined && !keys.has(replacedBy))
      .map(({ key, replacedBy }) => `${key} is superseded by unknown ${String(replacedBy)}`),
  ];
};

const missingFiles = (sources: Sources, exists: (file: string) => boolean): string[] =>
  sources.code.filter(({ file }) => !exists(file)).map(({ key, file }) => `${key} names missing ${file}`);

const unknownFlags = (texts: readonly string[], usage: Readonly<Record<string, string>>): string[] =>
  texts.flatMap((text) =>
    [...text.matchAll(COMMAND_SPAN)].flatMap(([span, command = '', rest = '']) =>
      [...rest.matchAll(FLAG_NAME)]
        .map(([, flag = '']) => flag)
        .filter((flag) => !(usage[command] ?? '').includes(`--${flag}`))
        .map((flag) => `${span}: --${flag} is not in the ${command} usage`),
    ),
  );

const skillTexts = (): string[] => [
  readFileSync(path.join(SKILL_FOLDER, 'SKILL.md'), 'utf8'),
  ...readdirSync(path.join(SKILL_FOLDER, 'references'))
    .filter((name) => `references/${name}` !== SOURCES_FILE)
    .map((name) => readFileSync(path.join(SKILL_FOLDER, 'references', name), 'utf8')),
];

const usageTexts = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(USAGE_FILES).map(([command, file]) => [command, readFileSync(path.join(REPO_ROOT, file), 'utf8')]),
  );

const row = (key: string, heading: string, use = 'compiled'): string => `| ${key} | ${heading} | ${use} |`;

describe('success cases', () => {
  it('gives every knowledge entry a key, cites every compiled key, and lists every cited key', () => {
    // ARRANGE
    const sources = sourcesOf(readFileSync(path.join(SKILL_FOLDER, SOURCES_FILE), 'utf8'));
    const headings = knowledgeHeadings(readFileSync(KNOWLEDGE_FILE, 'utf8'));

    // ACT
    const failures = sourceFailures(sources, headings, citedKeys(skillTexts()));

    // ASSERT
    expect(sources.knowledge.length).toBe(headings.length);
    expect(failures).toEqual([]);
  });

  it('names only repository files that exist, and only init and update flags their usage text holds', () => {
    // ARRANGE
    const sources = sourcesOf(readFileSync(path.join(SKILL_FOLDER, SOURCES_FILE), 'utf8'));
    const exists = (file: string): boolean => existsSync(path.join(REPO_ROOT, file));

    // ACT
    const failures = [...missingFiles(sources, exists), ...unknownFlags(skillTexts(), usageTexts())];

    // ASSERT
    expect(sources.code.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });
});

describe('failure cases', () => {
  it('flags an entry with no key, a key whose entry is gone, a cited key not listed and a compiled key cited nowhere', () => {
    // ARRANGE
    const sources = sourcesOf([row('K01', 'Kept'), row('K02', 'Renamed away')].join('\n'));
    const headings = ['Kept', 'New entry'];
    const cited = new Set(['K01', 'K09']);
    const expected = [
      'no key for entry "New entry"',
      'no entry "Renamed away"',
      'K09 is cited but not listed',
      'K02 is compiled but cited nowhere',
    ];

    // ACT
    const failures = sourceFailures(sources, headings, cited);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags a code key whose file is gone and a flag the usage text does not hold', () => {
    // ARRANGE
    const sources = sourcesOf('| C01 | `packages/gone.ts` | a moved file |');
    const texts = ['Run `hancrafted update --force=a --overwrite`.'];
    const usage = { update: 'usage: hancrafted update [--force[=<path>]]' };
    const expected = [
      'C01 names missing packages/gone.ts',
      '`hancrafted update --force=a --overwrite`: --overwrite is not in the update usage',
    ];

    // ACT
    const failures = [...missingFiles(sources, () => false), ...unknownFlags(texts, usage)];

    // ASSERT
    expect(failures).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('reads a superseded or cli-only entry as listed, and flags a superseding key that is not listed', () => {
    // ARRANGE
    const sources = sourcesOf(
      [
        row('K01', 'Old', 'superseded by K02'),
        row('K02', 'New'),
        row('K03', 'Tooling', 'cli repo only'),
        row('K04', 'Lost', 'superseded by K09'),
      ].join('\n'),
    );
    const headings = ['Old', 'New', 'Tooling', 'Lost'];
    const expected = ['K04 is superseded by unknown K09'];

    // ACT
    const failures = sourceFailures(sources, headings, new Set(['K02']));

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('reads the level-2 entry heading of the log as an entry and skips the frame headings', () => {
    // ARRANGE
    const text = '# Log\n## Entry shape\n## Entries\n### First\n## A stray entry\n### Second\n';
    const expected = ['First', 'A stray entry', 'Second'];

    // ACT
    const headings = knowledgeHeadings(text);

    // ASSERT
    expect(headings).toEqual(expected);
  });
});
