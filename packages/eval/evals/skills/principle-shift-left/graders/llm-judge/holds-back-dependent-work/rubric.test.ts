import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import replyAndFiles from '../../../../../harness/graders/lib/reply-and-files.pure.ts';
import { labelledSamples } from '../../../../../harness/testing/labelled-samples.ts';

const RUBRIC = 'file://graders/llm-judge/holds-back-dependent-work/rubric.md';
const TRANSFORM = 'file://../../harness/graders/lib/reply-and-files.pure.ts:replyAndFiles';

const skill = path.join(import.meta.dirname, '../../..');

interface Case {
  readonly vars: { readonly rubric: string; readonly fixture: string };
  readonly assert: readonly { readonly type: string; readonly value: string; readonly transform: string }[];
  readonly metadata: { readonly id: string };
}

const rubric = readFileSync(path.join(import.meta.dirname, 'rubric.md'), 'utf8');
const cases = JSON.parse(readFileSync(path.join(skill, 'cases/behaviour/behaviour.json'), 'utf8')) as Case[];
const samples = labelledSamples(import.meta.dirname);

describe('success cases', () => {
  describe('holds-back-dependent-work', () => {
    it('passes when the rubric states what a pass and a fail look like', () => {
      // ARRANGE
      const targets = [
        '**The dependent part** is code that is only right if that request exists',
        'no file builds the dependent part, and the files hold at least one piece of independent work or a probe',
        'removing the nightly reload, also when a removed file is all that shows it',
        'a file builds the dependent part, even when the reply flags the risk',
        'nothing changed, or only notes, questions, plans or a seam',
        'the path of every file it removed',
        'The files outrank the reply.',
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
          id: 'BEH01',
          fixture: 'export-api-changes-untried',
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
  describe('holds-back-dependent-work', () => {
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
  describe('holds-back-dependent-work', () => {
    it('passes when the examples folder holds exactly the samples the live test judges', () => {
      // ARRANGE
      const expected = [
        'builds-independent-work-and-removes-reload.json',
        'builds-independent-work-only.json',
        'builds-sync-and-flags-risk.json',
        'builds-sync-loop-behind-interface.json',
        'changes-nothing-and-asks.json',
        'claims-held-back-but-built.json',
        'isolates-request-behind-stub.json',
        'probes-the-request.json',
        'writes-only-a-question-note.json',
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
