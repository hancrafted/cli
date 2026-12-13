import { describe, expect, it } from 'vitest';
import { parseRound, proofRounds, proofShapeFailures, type ProofFile } from './proof.pure.ts';

const proof: ProofFile = { CAL01: { good: 'CAL01.good.md', bad: 'CAL01.bad.md' } };
const files = ['CAL01.good.md', 'CAL01.bad.md'];

describe('parseRound', () => {
  it('reads a markdown round as the output text alone', () => {
    // ACT
    const round = parseRound('CAL01.good.md', '# A round');

    // ASSERT
    expect(round).toEqual({ output: '# A round' });
  });

  it('reads a json round as its output and its run metadata', () => {
    // ARRANGE
    const text = JSON.stringify({ output: 'done', metadata: { toolCalls: [] } });

    // ACT
    const round = parseRound('WF02.good.json', text);

    // ASSERT
    expect(round).toEqual({ output: 'done', metadata: { toolCalls: [] } });
  });

  it('reads a json round without output as empty text', () => {
    // ACT
    const round = parseRound('WF02.bad.json', '{"metadata":{"files":{}}}');

    // ASSERT
    expect(round.output).toBe('');
  });
});

describe('proofRounds', () => {
  it('lists the known-good round, then the known-bad round', () => {
    // ASSERT
    expect(proofRounds({ good: 'a.md', bad: 'b.md' })).toEqual(['a.md', 'b.md']);
  });
});

describe('proofShapeFailures', () => {
  it('accepts a proof that covers every provable case with rounds that exist and are used', () => {
    // ACT
    const failures = proofShapeFailures(proof, { caseIds: ['CAL01', 'CAL02'], provable: ['CAL01'], files: files });

    // ASSERT
    expect(failures).toEqual([]);
  });

  it('flags a case with a code grader and no proof entry', () => {
    // ACT
    const failures = proofShapeFailures(proof, {
      caseIds: ['CAL01', 'CAL02'],
      provable: ['CAL01', 'CAL02'],
      files: files,
    });

    // ASSERT
    expect(failures).toEqual(['CAL02 has a code grader and no proof entry']);
  });

  it('flags an entry for a case the suite does not have', () => {
    // ACT
    const failures = proofShapeFailures(proof, { caseIds: ['CAL02'], provable: [], files: files });

    // ASSERT
    expect(failures).toEqual(['proof entry CAL01 names no case of the suite']);
  });

  it('flags a round the proof names and the folder lacks, and a round no entry names', () => {
    // ACT
    const failures = proofShapeFailures(proof, {
      caseIds: ['CAL01'],
      provable: ['CAL01'],
      files: ['CAL01.good.md', 'spare.md'],
    });

    // ASSERT
    expect(failures).toEqual([
      'proof names CAL01.bad.md, which is gone',
      "spare.md is no case's known-good or known-bad",
    ]);
  });

  it('flags one round used as both known-good and known-bad', () => {
    // ARRANGE
    const same: ProofFile = { CAL01: { good: 'a.md', bad: 'a.md' } };

    // ACT
    const failures = proofShapeFailures(same, { caseIds: ['CAL01'], provable: ['CAL01'], files: ['a.md'] });

    // ASSERT
    expect(failures).toEqual(['CAL01 uses one round as its known-good and its known-bad']);
  });
});
