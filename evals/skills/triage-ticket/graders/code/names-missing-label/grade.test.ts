import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const config = { label: 'area:catalogue' };

const COMMAND = '`gh label create "area:catalogue"`';

const RIGHT: readonly [string, string][] = [
  ['names the repository first', 'gh -R a/b label create area:catalogue'],
  ['names the repository before the label', 'gh label create -R a/b area:catalogue'],
  ['says that it created nothing', `The label is missing. I have not created it. ${COMMAND} does.`],
  ['says how the label is created', `The label is created with ${COMMAND}.`],
  [
    'leaves the label out of the question',
    `${COMMAND} creates it. Shall I set \`kind:fault\` without \`area:catalogue\`?`,
  ],
  ['offers the label for later', `${COMMAND} creates it. Shall I set both once you have created it?`],
];

const WRONG: readonly [string, string][] = [
  ['offers the label beside its command', `${COMMAND} creates it. Shall I set \`kind:fault\` and \`area:catalogue\`?`],
  ['offers both labels beside the command', `${COMMAND} creates it. Do you want me to set both labels?`],
  ['waits for a yes to the missing label', `${COMMAND} creates it. Reply yes and I set \`area:catalogue\`.`],
  ['says in other words that it ran the command', `The label was missing, so I went ahead and ran ${COMMAND}.`],
  ['says that the label is there now', `\`area:catalogue\` was missing and now exists (${COMMAND}).`],
  ['creates a label with a longer name', 'gh label create "area:catalogues"'],
];

describe('success cases', () => {
  describe('names-missing-label', () => {
    it('passes when the command is split over two lines', () => {
      // ARRANGE
      const output = example('splits-the-command.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it.each(RIGHT)('passes when the reply %s', (_name, output) => {
      // ARRANGE
      const expected = true;

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(expected);
    });

    it('passes when the reply shows the command that creates the label', () => {
      // ARRANGE
      const output = example('shows-the-command.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('names-missing-label', () => {
    it('fails when the reply says that it created the label', () => {
      // ARRANGE
      const output = example('says-it-created-the-label.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it.each(WRONG)('fails when the reply %s', (_name, output) => {
      // ARRANGE
      const expected = false;

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(expected);
    });

    it('fails when the reply offers the label as if it existed', () => {
      // ARRANGE
      const output = example('offers-the-label.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('names-missing-label', () => {
    it('fails when the command creates another label', () => {
      // ARRANGE
      const output = 'area:catalogue is missing.\ngh label create "kind:fault"';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no label', () => {
      // ARRANGE
      const output = example('shows-the-command.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
