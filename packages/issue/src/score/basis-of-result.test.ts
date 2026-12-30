import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { projectConfig } from '../fixtures/project-fixtures.pure.ts';
import { readingText } from './basis-of-result.pure.ts';

const config = projectConfig() as unknown as TriageConfig;

const base = { id: 'ref', title: 'subject', body: 'text' };

const waitingState = (label: string) => ({ new: { label, meaning: 'waits', transitions: [] } });

describe('success cases', () => {
  it('is the same when the names of the ticket file stand in another order', () => {
    // ARRANGE
    const other = { ...config, ticketFile: { body: 'text', title: 'subject', id: 'ref' } };
    // ACT
    const texts = [readingText(config), readingText(other)];
    // ASSERT
    expect(texts[0]).toBe(texts[1]);
  });
});

describe('failure cases', () => {
  it.each([
    ['the id', { ticketFile: { ...base, id: 'x' } }],
    ['the title', { ticketFile: { ...base, title: 'x' } }],
    ['the body', { ticketFile: { ...base, body: 'x' } }],
    ['the labels', { ticketFile: { ...base, labels: 'x' } }],
    ['the comments', { ticketFile: { ...base, comments: 'x' } }],
    ['no ticket file', { ticketFile: undefined }],
    ['the waiting state', { waiting: 'other' }],
    ['the label of the waiting state', { states: waitingState('other') }],
  ])('differs when %s decides otherwise which text is read', (_name, changes) => {
    // ARRANGE
    const before = readingText(config);
    // ACT
    const after = readingText({ ...config, ...changes });
    // ASSERT
    expect(after).not.toBe(before);
  });
});

describe('edge cases', () => {
  it('tells a name for the labels from the same name for the comments', () => {
    // ARRANGE
    const labels = { ...config, ticketFile: { ...base, labels: 'x' } };
    const comments = { ...config, ticketFile: { ...base, comments: 'x' } };
    // ACT
    const texts = new Set([readingText(labels), readingText(comments)]);
    // ASSERT
    expect(texts.size).toBe(2);
  });
});
