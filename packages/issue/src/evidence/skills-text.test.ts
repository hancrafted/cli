import type { Assets } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { skillsSent } from './skills-text.impure.ts';

const assetsWith = (evidence: string): Assets => ({
  text: (id) => (id.includes('evidence') ? evidence : '# Triage'),
  list: () => [],
});

describe('success cases', () => {
  it('counts a change of the evidence prompt as another skill', () => {
    // ARRANGE
    const config = evidenceDocument(configDocument()) as unknown as TriageConfig;
    // ACT
    const actual = ['# One', '# Two'].map((evidence) => skillsSent(assetsWith(evidence), config));
    // ASSERT
    expect(new Set(actual).size).toBe(2);
  });
});

describe('failure cases', () => {
  it('has no text to send when an asset cannot be read', () => {
    // ARRANGE
    const config = evidenceDocument(configDocument()) as unknown as TriageConfig;
    const text = (): string => {
      throw new Error('no such asset');
    };
    // ACT
    const actual = () => skillsSent({ text, list: () => [] }, config);
    // ASSERT
    expect(actual).toThrow('no such asset');
  });
});

describe('edge cases', () => {
  it('ignores the evidence prompt with a config in which no state says when', () => {
    // ARRANGE
    const config = configDocument() as unknown as TriageConfig;
    // ACT
    const actual = ['# One', '# Two'].map((evidence) => skillsSent(assetsWith(evidence), config));
    // ASSERT
    expect(actual).toEqual(['# Triage', '# Triage']);
  });
});
