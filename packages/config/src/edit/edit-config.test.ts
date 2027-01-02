import { describe, expect, it } from 'vitest';

import { editConfig } from './edit-config.pure.ts';
import {
  configText,
  configValues,
  generatedConfig,
  oneOf,
  randomFrom,
  textsFor,
  withEntry,
  withNewEntry,
} from './generated-configs.testing.ts';
import type { GeneratedConfig, Place } from './generated-configs.types.ts';

const SEEDS = Array.from({ length: 3_000 }, (_, seed) => seed);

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
});

describe('failure cases', () => {
  it.each([
    ['a config that is broken', 'adr: {\n', /because the config is broken/],
    ['a value that an alias repeats', 'adr: &all\n  packs: &packs [hmod]\nmore: *packs\n', /edit the config by hand/],
    ['a section that is a list', 'adr:\n  - packs\n', /edit the config by hand/],
    ['a section that is an alias', 'base: &base { packs: [] }\nadr: *base\n', /edit the config by hand/],
    ['a map in the place of the list', 'adr:\n  packs:\n    hmod: true\n', /edit the config by hand/],
    ['a list that has another item', 'adr:\n  packs: [hmod, hdoc]\n', /can only get new items behind the ones it has/],
    ['a list in another order', 'adr:\n  packs: [evl, hmod]\n', /can only get new items behind the ones it has/],
    ['a longer list', 'adr:\n  packs: [hmod, evl, hdoc]\n', /can only get new items behind the ones it has/],
    ['a list with an item that is null', 'adr:\n  packs:\n    - # none\n', /can only get new items behind/],
    ['a text with a comment inside', 'adr:\n  packs: >- # keep me\n    hmod\n', /move the comment above the key/],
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
    ['an empty section behind such a mark', '\uFEFFadr:\nslots: 1\n', '\uFEFFadr:\n  packs: [hmod]\nslots: 1\n'],
    ['an empty map that closes on the next line', 'adr: {\n}\n', 'adr: { packs: [hmod]\n}\n'],
    ['a list that closes on the next line', 'adr:\n  packs: [\n  ]\n', 'adr:\n  packs: [hmod\n  ]\n'],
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

  it('quotes a word that YAML reads as something else, and finds a key that is a number', () => {
    // ARRANGE
    const text = '1: { packs: [] }\n';

    // ACT
    const actual = editConfig(text, ['1', 'packs'], ['true', 'null', 'hmod']);

    // ASSERT
    expect(actual).toBe("1: { packs: ['true', 'null', hmod] }\n");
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

  it('writes false for a setting that is off, and keeps it when it is there', () => {
    // ARRANGE
    const hook = ['verify', 'gitHooks', 'pre-push'] as const;
    const texts = [
      'verify:\n  gitHooks:\n    pre-commit: commit\n',
      'verify:\n  gitHooks:\n    pre-push: false # off\n',
    ];
    const expected = ['verify:\n  gitHooks:\n    pre-commit: commit\n    pre-push: false\n', texts[1]];

    // ACT
    const actual = texts.map((text) => editConfig(text, hook, false));

    // ASSERT
    expect(actual).toEqual(expected);
  });
});
