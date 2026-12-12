import { describe, expect, it } from 'vitest';
import { aimedGraders, failsFor, proofOutputs, type Proof } from './proof.pure.ts';

const proof: Proof = {
  passes: ['good.md'],
  fails: ['bad.md', { output: 'half-bad.md', grader: 'file://graders/code/a.ts' }],
};

describe('failsFor', () => {
  it('gives the grader a bare name and the entries aimed at it', () => {
    expect(failsFor(proof, 'file://graders/code/a.ts')).toEqual(['bad.md', 'half-bad.md']);
  });

  it('leaves out the entries aimed at another grader', () => {
    expect(failsFor(proof, 'file://graders/code/b.ts')).toEqual(['bad.md']);
  });
});

describe('proofOutputs and aimedGraders', () => {
  it('lists every output the proof names', () => {
    expect(proofOutputs(proof)).toEqual(['good.md', 'bad.md', 'half-bad.md']);
  });

  it('lists the graders entries are aimed at', () => {
    expect(aimedGraders(proof)).toEqual(['file://graders/code/a.ts']);
  });
});
