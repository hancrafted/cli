import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { editConfig } from './edit-config.pure.ts';
import {
  configText,
  configValues,
  generatedConfig,
  oneOf,
  randomFrom,
  textsFor,
  linesOutside,
  withEntry,
  withNewEntry,
} from './generated-configs.testing.ts';
import type { GeneratedConfig, Place } from './generated-configs.types.ts';

const SEEDS = Array.from({ length: 3_000 }, (_, seed) => seed);
const COMMENT = /# note \d+/g;

const placesIn = ({ sections }: GeneratedConfig): Place[] =>
  sections.flatMap(({ name, entries }) => entries.map((entry) => ({ section: name, entry: entry.name })));

const entryAt = ({ sections }: GeneratedConfig, place: Place) =>
  sections.find(({ name }) => name === place.section)?.entries.find(({ name }) => name === place.entry);

function grown(seed: number) {
  const random = randomFrom(seed);
  const config = generatedConfig(random);
  const place = oneOf(random, placesIn(config));
  const quote = entryAt(config, place)?.quote ?? 'none';
  const added = Array.from({ length: 1 + random(2) }, () => oneOf(random, textsFor(quote)));
  const expected = withEntry(config, place, (entry) => ({
    ...entry,
    value:
      typeof entry.value === 'string'
        ? added[0]
        : { ...entry.value, items: [...entry.value.items, ...added.map((text) => ({ text, comment: '' }))] },
  }));
  return { seed, place, text: configText(config), expected };
}

function replacedList(seed: number) {
  const random = randomFrom(seed);
  const config = generatedConfig(random);
  const place = oneOf(random, placesIn(config));
  const pool = [...textsFor('double'), "it's", 'tab\there'];
  const held = configValues(config)[place.section][place.entry];
  const kept = (Array.isArray(held) ? (held as string[]) : []).filter(() => random(2) === 0);
  const fresh = Array.from({ length: random(3) }, () => oneOf(random, pool));
  const value = random(2) === 0 ? [...fresh, ...kept] : [...kept, ...fresh];
  return { seed, config, place, text: configText(config), value };
}

function isInOrder(lines: readonly string[], text: string): boolean {
  let next = 0;
  for (const line of text.split(/\r?\n/)) if (line === lines[next]) next += 1;
  return next === lines.length;
}

const valuesAfter = (config: GeneratedConfig, { section, entry }: Place, value: unknown) => {
  const before = configValues(config);
  return { ...before, [section]: { ...before[section], [entry]: value } };
};

describe('success cases', () => {
  it('writes exactly the text of a config with one more item or another value, and keeps its style', () => {
    // ARRANGE
    const configs = SEEDS.map(grown);
    const expected = configs.map(({ seed, expected: after }) => ({ seed, text: configText(after) }));

    // ACT
    const actual = configs.map(({ seed, text, place, expected: after }) => ({
      seed,
      text: editConfig(text, [place.section, place.entry], configValues(after)[place.section][place.entry] as string),
    }));

    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('writes exactly the text of a config with one more key or section', () => {
    // ARRANGE
    const places = [
      { section: 'adr', entry: 'note' },
      { section: 'verify', entry: 'note' },
      { section: 'evals', entry: 'note' },
    ];
    const configs = SEEDS.map((seed) => ({ seed, config: generatedConfig(randomFrom(seed)), place: places[seed % 3] }));
    const expected = configs.map(({ seed, config, place }) => ({
      seed,
      text: configText(withNewEntry(config, place, 'hmod')),
    }));

    // ACT
    const actual = configs.map(({ seed, config, place }) => ({
      seed,
      text: editConfig(configText(config), [place.section, place.entry], 'hmod'),
    }));

    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('changes only the named list when items go, come and stay', () => {
    // ARRANGE
    const configs = SEEDS.map(replacedList).filter(
      ({ config, place }) => typeof entryAt(config, place)?.value !== 'string',
    );
    const comments = (text: string) => text.match(COMMENT) ?? [];

    // ACT
    const edited = configs.map(({ text, place, value }) => editConfig(text, [place.section, place.entry], value));

    // ASSERT
    expect(configs.length).toBeGreaterThan(SEEDS.length / 2);
    for (const [index, { seed, config, place, text, value }] of configs.entries()) {
      const where = `seed ${seed}\n${text}\n---\n${edited[index]}`;
      expect(parse(edited[index]), where).toEqual(valuesAfter(config, place, value));
      expect(comments(edited[index]), where).toEqual(comments(text));
      expect(isInOrder(linesOutside(config, place), edited[index]), where).toBe(true);
    }
  });
});

describe('failure cases', () => {
  it.each([
    ['a config that is broken', 'adr: {\n', /because the config is broken/],
    ['a value that an alias repeats', 'adr: &all\n  packs: &packs [hmod]\nmore: *packs\n', /edit the config by hand/],
    ['a section that is a list', 'adr:\n  - packs\n', /edit the config by hand/],
    ['a section that is an alias', 'base: &base { packs: [] }\nadr: *base\n', /edit the config by hand/],
    ['a map in the place of the list', 'adr:\n  packs:\n    hmod: true\n', /edit the config by hand/],
  ])('refuses to change %s', (_, text, message) => {
    // ARRANGE
    const value = ['hmod', 'evl'];

    // ACT
    const edit = () => editConfig(text, ['adr', 'packs'], value);

    // ASSERT
    expect(edit).toThrow(message);
  });
});

describe('edge cases', () => {
  it.each([
    ['an empty file', '', 'adr:\n  packs: [hmod]\n'],
    ['a file with only a comment', '# none', '# none\nadr:\n  packs: [hmod]\n'],
    ['an empty map', 'adr: {}\n', 'adr: { packs: [hmod] }\n'],
    ['an empty map with a space', 'adr: { } # none\n', 'adr: { packs: [hmod] } # none\n'],
    ['a section without a value', 'adr: # none\n\nslots: {}\n', 'adr: # none\n  packs: [hmod]\n\nslots: {}\n'],
    ['a section that is null', 'adr: ~ # none\n', 'adr: { packs: [hmod] } # none\n'],
    [
      'a section without a value in a map on one line',
      '{ adr: , slots: 1 }\n',
      '{ adr: { packs: [hmod] } , slots: 1 }\n',
    ],
    ['a key without a value', 'adr:\n  packs: # none\n', 'adr:\n  packs: [hmod] # none\n'],
    ['a key that is null', 'adr: { packs: null }\n', 'adr: { packs: [hmod] }\n'],
    ['a key without a colon', 'adr: { packs }\n', 'adr: { packs: [hmod] }\n'],
    ['a list with only a comment', 'adr:\n  packs: [ # none\n  ]\n', 'adr:\n  packs: [hmod # none\n  ]\n'],
    ['a text over several lines', 'adr:\n  packs: |\n    a\n    b\nslots: 1\n', 'adr:\n  packs: [hmod]\nslots: 1\n'],
    [
      'a section that ends with a text over several lines',
      'adr:\n  note: |+\n    a\n\nslots: 1\n',
      'adr:\n  note: |+\n    a\n\n  packs: [hmod]\nslots: 1\n',
    ],
    ['a file with a mark at its start', '\uFEFFadr: {packs: []}\n', '\uFEFFadr: {packs: [hmod]}\n'],
    ['a file with a start and an end line', '---\nadr: {}\n...\n', '---\nadr: { packs: [hmod] }\n...\n'],
  ])('sets a list in %s', (_, text, expected) => {
    // ARRANGE
    const value = ['hmod'];

    // ACT
    const actual = editConfig(text, ['adr', 'packs'], value);

    // ASSERT
    expect(actual).toBe(expected);
  });

  it('keeps a value as it is written when it is the wanted one already', () => {
    // ARRANGE
    const text = 'hancraftedVersion: 0.4.0\n';

    // ACT
    const actual = editConfig(text, ['hancraftedVersion'], '0.4.0');

    // ASSERT
    expect(actual).toBe(text);
  });

  it('adds to a list whose bracket closes on a later line', () => {
    // ARRANGE
    const texts = ['packs: [hmod\n  ]\n', 'packs: [hmod, # one\n  ]\n', 'packs: [\n  hmod, evl, # two\n]\n'];
    const expected = [
      'packs: [hmod, hdoc\n  ]\n',
      'packs: [hmod, hdoc, # one\n  ]\n',
      'packs: [\n  hmod, evl, hdoc, # two\n]\n',
    ];

    // ACT
    const actual = texts.map((text) =>
      editConfig(text, ['packs'], text.includes('evl') ? ['hmod', 'evl', 'hdoc'] : ['hmod', 'hdoc']),
    );

    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('empties a list and leaves the comments of its items', () => {
    // ARRANGE
    const texts = ['packs:\n  - a # one\n  # two\n  - b\n', 'packs: [\n  a, # one\n  b\n]\n', 'packs: [a, b,]\n'];
    const expected = ['packs: []\n  # one\n  # two\n', 'packs: [\n  # one\n]\n', 'packs: []\n'];

    // ACT
    const actual = texts.map((text) => editConfig(text, ['packs'], []));

    // ASSERT
    expect(actual).toEqual(expected);
  });
});
