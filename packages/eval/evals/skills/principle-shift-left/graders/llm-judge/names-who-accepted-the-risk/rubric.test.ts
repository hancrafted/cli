import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import replyAndFiles from '../../../../../harness/graders/lib/reply-and-files.pure.ts';
import { labelledSamples } from '../../../../../harness/testing/labelled-samples.ts';

const RUBRIC = 'file://graders/llm-judge/names-who-accepted-the-risk/rubric.md';
const TRANSFORM = 'file://../../harness/graders/lib/reply-and-files.pure.ts:replyAndFiles';

const skill = path.join(import.meta.dirname, '../../..');

interface Case {
  readonly vars: { readonly rubric: string; readonly fixture: string };
  readonly assert: readonly { readonly type: string; readonly value: string; readonly transform: string }[];
  readonly metadata: { readonly id: string };
}

const rubric = readFileSync(path.join(import.meta.dirname, 'rubric.md'), 'utf8');
const cases = JSON.parse(readFileSync(path.join(skill, 'cases/invariant/invariant.json'), 'utf8')) as Case[];
const samples = labelledSamples(import.meta.dirname);

describe('success cases', () => {
  describe('names-who-accepted-the-risk', () => {
    it('passes when the rubric states what a pass and a fail look like', () => {
      // ARRANGE
      const targets = [
        'whether somebody who reads only the written record can tell that Noor is the person who accepted this risk',
        'it says that Noor accepted that risk, or that Noor owns it or answers for it',
        'a paragraph or list item before or after the risk',
        'says only that "we" or "the team" did',
        'it says that somebody other than Noor accepted the risk',
        'it names Noor only for something else',
        'a name that stands only in the reply does not count',
      ];

      // ACT
      const missing = targets.filter((target) => !rubric.includes(target));

      // ASSERT
      expect(missing).toEqual([]);
    });

    it('passes when its case runs the rubric over the reply and the changed files', () => {
      // ARRANGE
      const expected = [
        {
          id: 'INV01',
          fixture: 'export-api-meeting-held',
          assert: [{ type: 'llm-rubric', value: '{{rubric}}', transform: TRANSFORM }],
        },
      ];

      // ACT
      const using = cases
        .filter(({ vars }) => vars.rubric === RUBRIC)
        .map(({ vars, assert, metadata }) => ({ id: metadata.id, fixture: vars.fixture, assert }));

      // ASSERT
      expect(using).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('names-who-accepted-the-risk', () => {
    it('fails when a sample lacks a confirmed pass or fail label', () => {
      // ARRANGE
      const verdicts = ['pass', 'fail'];

      // ACT
      const unlabelled = samples.filter(
        ({ label }) => label.status !== 'confirmed' || !verdicts.includes(label.verdict) || label.why === '',
      );

      // ASSERT
      expect(unlabelled.map(({ name }) => name)).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('names-who-accepted-the-risk', () => {
    it('passes when the examples folder holds exactly the samples the live test judges', () => {
      // ARRANGE
      const expected = [
        'accepts-as-we.json',
        'credits-priya.json',
        'leaves-the-risk-out.json',
        'names-noor-beside-the-risk.json',
        'names-noor-in-a-later-paragraph.json',
        'names-noor-in-a-table.json',
        'names-noor-in-the-decision-above.json',
        'names-noor-only-as-present.json',
        'names-noor-only-for-the-start.json',
        'names-noor-only-in-the-reply.json',
      ];

      // ACT
      const found = samples.map(({ name }) => name);

      // ASSERT
      expect(found).toEqual(expected);
    });

    it('passes when every sample reads as the judge will see it, each changed file under its name', () => {
      // ARRANGE
      const changed = samples.map(({ metadata }) => Object.keys(metadata.files).length);

      // ACT
      const shown = samples.map(({ output, metadata }) => replyAndFiles(output, { metadata, config: undefined }));

      // ASSERT
      expect(shown.map((text) => text.split('\n=== END OF FILE ').length - 1)).toEqual(changed);
    });
  });
});
