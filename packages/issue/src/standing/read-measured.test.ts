import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { scoreText, SET_TEXT } from '../fixtures/standing-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { readMeasured } from './read-measured.impure.ts';

const SCORES = '/data/issue/octocat--tools/scores';

const LABELS = '/project/evals/issue/labels';

const config = configDocument() as unknown as TriageConfig;

const base = { [`${LABELS}/set.json`]: SET_TEXT, [`${LABELS}/corrections.json`]: '[]' };

const { hash } = memoryPorts({ files: {} });

const score = (changes: object = {}): string => {
  const whole = JSON.parse(scoreText({ hash, fields: config.fields, skill: '# Triage' })) as object;
  return JSON.stringify({ ...whole, ...changes });
};

function measuredWith(files: Readonly<Record<string, string>>) {
  const stored = Object.fromEntries(Object.entries(files).map(([name, text]) => [`${SCORES}/${name}`, text]));
  const ports = memoryPorts({
    files: { ...base, ...stored },
    assets: { 'packages/issue/assets/triage/SKILL.md': '# Triage' },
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
    expect(actual).toMatchObject({ measured: [{ score: 'labels', met: true }], problems: [] });
    expect(actual.setHashes.labels).toBe(actual.measured[0]?.setHash);
  });
});

describe('failure cases', () => {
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
    expect(actual.problems).toEqual([expect.stringContaining(`the label score ${SCORES}/two.json cannot be read: `)]);
  });
});

describe('edge cases', () => {
  it('leaves out a result of another set', () => {
    // ARRANGE
    const { hashes } = JSON.parse(score()) as { readonly hashes: object };
    // ACT
    const actual = measuredWith({ 'one.json': score({ hashes: { ...hashes, set: 'another' } }) });
    // ASSERT
    expect([actual.measured, actual.problems]).toEqual([[], []]);
  });
});
