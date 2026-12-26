import { createHash } from 'node:crypto';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { makeDir, runBash, writeTree } from './test-helpers.ts';

const WORKFLOW_TEXT = 'one option per entry under Workflows in the Template map.';
const CONCERNS_TEXT = 'Which concerns do you own in this Session?';
const READING_TEXT = 'offer 3 or 4 styles derived from C1 to C3.';

const MODEL = [
  '# Mental model: Calibration',
  '',
  '1. **C1 Workflow**: ' + WORKFLOW_TEXT,
  '2. **C2 Concerns**: ' + CONCERNS_TEXT,
  '1. **C4 Reading style**: ' + READING_TEXT,
  '',
  'Prose with **C9 Not a question** mentioned in passing.',
  '',
].join('\n');

const HASH_LENGTH = 8;

function hashOf(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, HASH_LENGTH);
}

function files(model: string, profile?: string): { model: string; profile: string; dir: string } {
  const dir = makeDir('profile');
  writeTree(dir, { 'mental-model.md': model, ...(profile === undefined ? {} : { 'calibration.md': profile }) });
  return { model: join(dir, 'mental-model.md'), profile: join(dir, 'calibration.md'), dir };
}

function profileWith(hashes: Record<string, string>, answers: string[]): string {
  const recorded = Object.entries(hashes).map(([label, hash]) => `  ${label}: ${hash}`);
  return [
    '---',
    'type: calibration',
    'stale_after: 2099-12-31',
    'refine: 0.5.0',
    'questions:',
    ...recorded,
    '---',
    '',
    '# Calibration profile',
    '',
    ...answers,
    '',
  ].join('\n');
}

const ANALOGIES_TEXT = 'a domain whose analogies you like, or none.';
const OPTIONAL_MODEL = [MODEL, '4. **C7 Analogies** (optional): ' + ANALOGIES_TEXT, ''].join('\n');
const SAVED_CONCERNS = '- **C2 Concerns:** Product.';
const SAVED_READING = '- **C4 Reading style:** concise.';

describe('success cases', () => {
  it('records the refine version and one hash per Calibration question', () => {
    // ARRANGE
    const { model, dir } = files(MODEL);
    const expected = [
      'refine: 0.6.0',
      'questions:',
      `  workflow: ${hashOf(WORKFLOW_TEXT)}`,
      `  concerns: ${hashOf(CONCERNS_TEXT)}`,
      `  reading-style: ${hashOf(READING_TEXT)}`,
      '',
    ].join('\n');
    // ACT
    const result = runBash('profile.sh', ['record', model, '0.6.0'], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(expected);
  });

  it('reports a profile whose recorded hashes all match as following the questions', () => {
    // ARRANGE
    const saved = profileWith({ concerns: hashOf(CONCERNS_TEXT), 'reading-style': hashOf(READING_TEXT) }, [
      SAVED_CONCERNS,
      SAVED_READING,
    ]);
    const { model, profile, dir } = files(MODEL, saved);
    const expected = 'Profile: current';
    // ACT
    const result = runBash('profile.sh', ['changed', model, profile], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });
});

describe('failure cases', () => {
  it('names a question whose text changed since the profile was saved', () => {
    // ARRANGE
    const saved = profileWith({ concerns: hashOf('an older wording'), 'reading-style': hashOf(READING_TEXT) }, [
      SAVED_CONCERNS,
      SAVED_READING,
    ]);
    const { model, profile, dir } = files(MODEL, saved);
    const expected = 'C2 concerns: changed\n';
    // ACT
    const result = runBash('profile.sh', ['changed', model, profile], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toBe(expected);
  });

  it('names a question the profile holds no answer for', () => {
    // ARRANGE
    const saved = profileWith({ concerns: hashOf(CONCERNS_TEXT) }, [SAVED_CONCERNS]);
    const { model, profile, dir } = files(MODEL, saved);
    const expected = 'C4 reading-style: missing\n';
    // ACT
    const result = runBash('profile.sh', ['changed', model, profile], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toBe(expected);
  });

  it('refuses a call with an unknown command', () => {
    // ARRANGE
    const { model, dir } = files(MODEL);
    const expected = 'Usage';
    const usageExit = 2;
    // ACT
    const result = runBash('profile.sh', ['rewrite', model], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain(expected);
  });

  it('refuses a missing profile', () => {
    // ARRANGE
    const { model, profile, dir } = files(MODEL);
    const expected = 'No profile';
    const usageExit = 2;
    // ACT
    const result = runBash('profile.sh', ['changed', model, profile], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain(expected);
  });
});

describe('edge cases', () => {
  it('records and compares a question marked optional by its text without the marker', () => {
    // ARRANGE
    const { model, dir } = files(OPTIONAL_MODEL);
    const saved = profileWith({ analogies: hashOf('an older wording') }, ['- **C7 Analogies:** none.']);
    const { profile } = files(OPTIONAL_MODEL, saved);
    const expectedRecord = `  analogies: ${hashOf(ANALOGIES_TEXT)}\n`;
    const expectedChanged = 'C7 analogies: changed\n';
    // ACT
    const recorded = runBash('profile.sh', ['record', model, '0.6.0'], dir);
    const changed = runBash('profile.sh', ['changed', model, profile], dir);
    // ASSERT
    expect(recorded.stdout).toContain(expectedRecord);
    expect(changed.stdout).toContain(expectedChanged);
  });

  it('maps a saved answer by its label when the profile numbers it differently', () => {
    // ARRANGE
    const saved = profileWith({}, ['- **C1 Concerns:** Product.', '- **C5 Reading style:** concise.']);
    const { model, profile, dir } = files(MODEL, saved);
    // ACT
    const result = runBash('profile.sh', ['changed', model, profile], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).not.toContain('missing');
  });

  it('names every answered question except the workflow as changed for a profile saved before versions', () => {
    // ARRANGE
    const saved = ['---', 'type: calibration', '---', '', SAVED_CONCERNS, SAVED_READING, ''].join('\n');
    const { model, profile, dir } = files(MODEL, saved);
    const expected = 'C2 concerns: changed\nC4 reading-style: changed\n';
    // ACT
    const result = runBash('profile.sh', ['changed', model, profile], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toBe(expected);
  });

  it('ignores a bold C-id in prose that is not a numbered question', () => {
    // ARRANGE
    const { model, dir } = files(MODEL);
    // ACT
    const result = runBash('profile.sh', ['record', model, '0.6.0'], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).not.toContain('not-a-question');
  });
});
