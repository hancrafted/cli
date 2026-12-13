import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROOF_FILE, PROOF_FOLDER, proofRounds, type ProofFile } from '../../../../harness/proof.pure.ts';

const graders = import.meta.dirname;
const skill = path.join(graders, '../..');
const RUBRIC_VAR = 'file://graders/llm-judge/';

interface Case {
  readonly description: string;
  readonly vars?: { readonly rubric?: string };
  readonly assert?: readonly { readonly type: string; readonly value?: unknown }[];
  readonly metadata?: { readonly id?: string };
}

const proofFolder = path.join(skill, 'cases/calibration', PROOF_FOLDER);
const proofs = JSON.parse(readFileSync(path.join(proofFolder, PROOF_FILE), 'utf8')) as ProofFile;
const rubrics = readdirSync(graders).filter((name) => name.endsWith('.md'));
const cases = (JSON.parse(readFileSync(path.join(skill, 'cases/calibration.json'), 'utf8')) as Case[]).filter(
  ({ assert = [] }) => assert.some(({ type }) => type === 'llm-rubric'),
);

describe('refine LLM-judge graders (AC-5, llm-judge)', () => {
  describe('success cases', () => {
    it('holds at least one rubric, and a case that runs it', () => {
      // ASSERT
      expect(rubrics.length).toBeGreaterThan(0);
      expect(cases.length).toBeGreaterThan(0);
    });

    it('loads each rubric a case names, from graders/llm-judge, as the var its llm-rubric assertion reads', () => {
      // ACT
      const wrong = cases.flatMap((testCase) => {
        const rubric = testCase.vars?.rubric ?? '';
        const named = rubric.startsWith(RUBRIC_VAR) ? rubric.slice(RUBRIC_VAR.length) : '';
        const values = (testCase.assert ?? []).filter(({ type }) => type === 'llm-rubric').map(({ value }) => value);
        return [
          ...(rubrics.includes(named) ? [] : [`${testCase.description}: no rubric ${rubric}`]),
          ...values.filter((value) => value !== '{{rubric}}').map(() => `${testCase.description}: value`),
        ];
      });

      // ASSERT
      expect(wrong).toEqual([]);
    });

    it('proves each LLM-judge case with a known-good and a known-bad round that exist in its case proof', () => {
      // ACT
      const wrong = cases.flatMap(({ description, metadata }) => {
        const entry = proofs[metadata?.id ?? ''];
        return entry === undefined
          ? [`${description}: no proof entry`]
          : proofRounds(entry)
              .filter((name) => !existsSync(path.join(proofFolder, name)))
              .map((name) => `${description}: no round ${name}`);
      });

      // ASSERT
      expect(wrong).toEqual([]);
    });

    it('states in each rubric what a pass and a fail look like', () => {
      // ACT
      const unclear = rubrics.filter((name) => {
        const text = readFileSync(path.join(graders, name), 'utf8');
        return !/\bpass/i.test(text) || !/\bfail/i.test(text);
      });

      // ASSERT
      expect(unclear).toEqual([]);
    });
  });
});
