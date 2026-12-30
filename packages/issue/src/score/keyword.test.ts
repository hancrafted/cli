import { describe, expect, it } from 'vitest';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import { keywordLabels } from './keyword.pure.ts';

const { fields } = configDocument() as TriageConfig;

const KEYWORDS = {
  type: { bug: ['broken'], feature: ['add', 'c++'] },
  domain: { markdown: ['markdown'], slots: ['slot', 'slot pool'] },
  concern: { performance: ['slow'], security: ['secret'] },
};

const labelsFor = (title: string, body = '') =>
  keywordLabels(waitingTicket({ title, body, comments: [] }), fields, KEYWORDS);

describe('success cases', () => {
  it.each([
    ['the value with the most hits', 'slot, slot and markdown', ['slots']],
    ['the first value on a tie', 'slot and markdown', ['markdown']],
    ['none without a hit', 'nothing', ['none']],
  ])('names for a field with some or none %s', (_what, title, expected) => {
    // ARRANGE
    const given = title;
    // ACT
    const actual = labelsFor(given);
    // ASSERT
    expect(actual.domain).toEqual(expected);
  });

  it.each([
    ['the value with the most hits', 'add, add, broken', ['feature']],
    ['the first value on a tie', 'add, broken', ['bug']],
    ['the first value without a hit', 'nothing', ['bug']],
  ])('names for a field with one value %s', (_what, title, expected) => {
    // ARRANGE
    const given = title;
    // ACT
    const actual = labelsFor(given);
    // ASSERT
    expect(actual.type).toEqual(expected);
  });

  it('names every value with a hit for a field that names what applies', () => {
    // ARRANGE
    const expected = ['performance', 'security'];
    // ACT
    const actual = labelsFor('slow, slow, secret');
    // ASSERT
    expect(actual.concern).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(['slots', 'timeslot', 'slot1', 'éslot'])('finds no word inside the longer word %s', (title) => {
    // ARRANGE
    const expected = ['none'];
    // ACT
    const actual = labelsFor(title);
    // ASSERT
    expect(actual.domain).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('reads the body and does not care about upper case', () => {
    // ARRANGE
    const expected = ['slots'];
    // ACT
    const actual = labelsFor('nothing', 'The SLOT is full');
    // ASSERT
    expect(actual.domain).toEqual(expected);
  });

  it('takes a word with special characters as it is', () => {
    // ARRANGE
    const expected = ['feature'];
    // ACT
    const actual = labelsFor('broken c++, c++');
    // ASSERT
    expect(actual.type).toEqual(expected);
  });
});
