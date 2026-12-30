import { SCORES } from '../fixtures/triage-world.impure.ts';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { scoreText, SET_TEXT } from '../fixtures/standing-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { replaySet } from '../replay/testing/replay-set.pure.ts';
import { readMeasured } from './read-measured.impure.ts';

const LABELS = '/project/evals/issue/labels';

const config = configDocument() as unknown as TriageConfig;

const base = { [`${LABELS}/set.json`]: SET_TEXT, [`${LABELS}/corrections.json`]: '[]' };

const { hash } = memoryPorts({ files: {} });

const score = (changes: object = {}): string => {
  const whole = JSON.parse(scoreText({ hash, fields: config.fields, skill: '# Triage' })) as object;
  return JSON.stringify({ ...whole, ...changes });
};

const CHECKS = '/project/evals/issue/checks';

const CHECK_FILES = { [`${CHECKS}/set.json`]: JSON.stringify(replaySet()), [`${CHECKS}/already-solved.json`]: '[]' };

function measuredWith(files: Readonly<Record<string, string>>, others: Readonly<Record<string, string>> = {}) {
  const stored = Object.fromEntries(Object.entries(files).map(([name, text]) => [`${SCORES}/${name}`, text]));
  const ports = memoryPorts({
    files: { ...base, ...stored, ...others },
    assets: {
      'skills/triage-ticket/references/label-ticket.md': '# Triage',
      'packages/issue/assets/prompts/triage-evidence.md': '# Evidence',
    },
  });
  return readMeasured({ ports, config, cwd: '/project' as AbsolutePath });
}

describe('success cases', () => {
  it('measures each stored result of the set of today', () => {
    // ARRANGE
    const files = { 'one.json': score(), 'one.md': 'the report' };
    // ACT
    const actual = measuredWith(files);
    // ASSERT
    expect(actual).toMatchObject({ measured: [{ score: 'labels', met: true }], problems: {} });
    expect(actual.setHashes.labels).toBe(actual.measured[0]?.setHash);
  });
});

describe('failure cases', () => {
  it.each([
    ['a result', { [`${SCORES}/checks-one.json`]: '{' }, `the check score ${SCORES}/checks-one.json cannot be read: `],
    ['the set', { [`${CHECKS}/set.json`]: '{' }, 'the check scores cannot be read: '],
    ['the list of what is solved', { [`${CHECKS}/already-solved.json`]: '{' }, 'the check scores cannot be read: '],
  ])('names %s of the check score that is broken, and measures the labels', (_name, files, expected) => {
    // ARRANGE
    const broken = { ...CHECK_FILES, ...files };
    // ACT
    const actual = measuredWith({ 'one.json': score() }, broken);
    // ASSERT
    expect(actual.measured).toMatchObject([{ score: 'labels' }]);
    expect(actual.problems).toEqual({ checks: [expect.stringContaining(expected)] });
  });

  it.each([
    ['is half written', '{"at":"2026'],
    ['has no field of today', JSON.stringify({ at: '2026-11-01T00:00:00Z' })],
    ['has a time that is no time', score({ at: 'yesterday' })],
    ['has a time without a zone', score({ at: '2026-11-01' })],
  ])('names a file that %s, and measures the others', (_name, text) => {
    // ARRANGE
    const files = { 'one.json': score(), 'two.json': text };
    // ACT
    const actual = measuredWith(files);
    // ASSERT
    expect(actual.measured).toHaveLength(1);
    expect(actual.problems.labels).toEqual([
      expect.stringContaining(`the label score ${SCORES}/two.json cannot be read: `),
    ]);
  });
});

describe('edge cases', () => {
  it('holds the hash of the set of the check score, when the project has one', () => {
    // ARRANGE
    const expected = hash.sha256(JSON.stringify(replaySet()));
    // ACT
    const actual = [measuredWith({}, CHECK_FILES), measuredWith({})];
    // ASSERT
    expect(actual.map(({ setHashes }) => setHashes.checks)).toEqual([expected, undefined]);
  });

  it('leaves out a result of another set', () => {
    // ARRANGE
    const { hashes } = JSON.parse(score()) as { readonly hashes: object };
    // ACT
    const actual = measuredWith({ 'one.json': score({ hashes: { ...hashes, set: 'another' } }) });
    // ASSERT
    expect([actual.measured, actual.problems]).toEqual([[], {}]);
  });
});
