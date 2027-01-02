import type { ConfigSection } from '@hancrafted/kernel';

import { isRecord } from './old-values.pure.ts';

export const OLD_MARKDOWN_FILE = 'markdown-harness.config.yaml';

const untouched = (name: string): ConfigSection<string, unknown> => ({
  name,
  defaults: undefined,
  check: (value) => ({ value, faults: [] }),
});

export const OLD_MARKDOWN_SECTIONS = [untouched('frontmatter'), untouched('body-structure'), untouched('indexes')];

type Change = (value: unknown) => unknown;
type Names = Readonly<Record<string, string>>;

const same: Change = (value) => value;

const ownOf = <T>(map: Readonly<Record<string, T>>, key: string, otherwise: T): T =>
  Object.hasOwn(map, key) ? map[key] : otherwise;

const renamed =
  (names: Names, changes: Readonly<Record<string, Change>> = {}): Change =>
  (value) => {
    if (!isRecord(value)) return value;
    const entries = Object.entries(value).map(
      ([key, old]) => [ownOf(names, key, key), ownOf(changes, key, same)(old)] as const,
    );
    return Object.fromEntries(entries.filter(([, changed]) => changed !== undefined));
  };

const eachIn =
  (change: Change): Change =>
  (list) =>
    Array.isArray(list) ? list.map(change) : list;

const eachValue =
  (change: Change): Change =>
  (map) =>
    isRecord(map) ? Object.fromEntries(Object.entries(map).map(([key, value]) => [key, change(value)])) : map;

const instructionOr =
  (none: string | undefined): Change =>
  (assess) =>
    isRecord(assess) && Object.keys(assess).every((key) => key === 'stale') ? (assess.stale ?? none) : assess;

const HEADING_WORDS: Names = {
  allow: 'allowed',
  forbid: 'forbidden',
  allowed: 'allow',
  forbidden: 'forbid',
};

const headingWord: Change = (word) =>
  typeof word === 'string' && Object.hasOwn(HEADING_WORDS, word) ? HEADING_WORDS[word] : word;

const heading: Change = (value) =>
  renamed({}, { allowed: eachIn(renamed({ title: 'value' })), headings: eachIn(heading) })(value);

const frontmatterRule = renamed(
  {
    excludeFiles: 'exclude',
    unknownKeys: 'unknownFields',
    assess: 'staleInstruction',
  },
  {
    assess: instructionOr(''),
    fields: eachValue(renamed({ itemMaxLength: 'maxItemLength' })),
  },
);

const bodyRule = renamed(
  {
    excludeFiles: 'exclude',
    types: 'documentTypes',
    undefinedHeadings: 'unknownHeadings',
  },
  { undefinedHeadings: headingWord, headings: eachIn(heading) },
);

export const markdownFromOldFile = renamed(
  { 'body-structure': 'bodyStructure' },
  {
    frontmatter: renamed(
      { assess: 'staleInstruction' },
      { assess: instructionOr(undefined), rules: eachIn(frontmatterRule) },
    ),
    'body-structure': renamed({}, { rules: eachIn(bodyRule) }),
    indexes: renamed({
      directories: 'folders',
      descriptionSource: 'descriptionFile',
    }),
  },
);
