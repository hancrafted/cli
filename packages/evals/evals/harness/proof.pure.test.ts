import { describe, expect, it } from 'vitest';

import { parseRound, proofRounds, proofShapeFailures, type ProofFile } from './proof.pure.ts';

const proof: ProofFile = { CAL01: { good: 'CAL01.good.md', bad: 'CAL01.bad.md' } };
const files = ['CAL01.good.md', 'CAL01.bad.md'];

describe('success cases', () => {
  it('reads a markdown round as the output text alone', () => {
    // ARRANGE
    const expected = { output: '# A round' };

    // ACT
    const round = parseRound('CAL01.good.md', '# A round');

    // ASSERT
    expect(round).toEqual(expected);
  });

  it('reads a json round as its output and its run metadata', () => {
    // ARRANGE
    const text = JSON.stringify({ output: 'done', metadata: { toolCalls: [] } });
    const expected = { output: 'done', metadata: { toolCalls: [] } };

    // ACT
    const round = parseRound('WF02.good.json', text);

    // ASSERT
    expect(round).toEqual(expected);
  });

  it('lists the known-good round, then the known-bad round', () => {
    // ARRANGE
    const expected = ['a.md', 'b.md'];

    // ACT
    const rounds = proofRounds({ good: 'a.md', bad: 'b.md' });

    // ASSERT
    expect(rounds).toEqual(expected);
  });

  it('accepts a proof that covers every provable case with rounds that exist and are used', () => {
    // ARRANGE
    const suite = { caseIds: ['CAL01', 'CAL02'], provable: ['CAL01'], files: files };

    // ACT
    const failures = proofShapeFailures(proof, suite);

    // ASSERT
    expect(failures).toEqual([]);
  });
});

describe('failure cases', () => {
  it('flags a case with a code grader and no proof entry', () => {
    // ARRANGE
    const suite = { caseIds: ['CAL01', 'CAL02'], provable: ['CAL01', 'CAL02'], files: files };
    const expected = ['CAL02 has a code grader and no proof entry'];

    // ACT
    const failures = proofShapeFailures(proof, suite);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags an entry for a case the suite does not have', () => {
    // ARRANGE
    const suite = { caseIds: ['CAL02'], provable: [], files: files };
    const expected = ['proof entry CAL01 names no case of the suite'];

    // ACT
    const failures = proofShapeFailures(proof, suite);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags a round the proof names and the folder lacks, and a round no entry names', () => {
    // ARRANGE
    const suite = { caseIds: ['CAL01'], provable: ['CAL01'], files: ['CAL01.good.md', 'spare.md'] };
    const expected = ['proof names CAL01.bad.md, which is gone', "spare.md is no case's known-good or known-bad"];

    // ACT
    const failures = proofShapeFailures(proof, suite);

    // ASSERT
    expect(failures).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('reads a json round without output as empty text', () => {
    // ARRANGE
    const text = '{"metadata":{"files":{}}}';

    // ACT
    const round = parseRound('WF02.bad.json', text);

    // ASSERT
    expect(round.output).toBe('');
  });

  it('flags one round used as both known-good and known-bad', () => {
    // ARRANGE
    const same: ProofFile = { CAL01: { good: 'a.md', bad: 'a.md' } };
    const expected = ['CAL01 uses one round as its known-good and its known-bad'];

    // ACT
    const failures = proofShapeFailures(same, { caseIds: ['CAL01'], provable: ['CAL01'], files: ['a.md'] });

    // ASSERT
    expect(failures).toEqual(expected);
  });
});
