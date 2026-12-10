/**
 * What `metadata.proof` of a case lists, by labeled output name. A `fails` entry is either a name (every code grader
 * of the case must fail it) or `{ output, grader }` (only that grader, written as in `assert`, must fail it).
 */
export type FailEntry = string | { readonly output: string; readonly grader: string };

export interface Proof {
  readonly passes: readonly string[];
  readonly fails: readonly FailEntry[];
}

/** The labeled output a `fails` entry names. */
export const failOutput = (entry: FailEntry): string => (typeof entry === 'string' ? entry : entry.output);

/** Every labeled output a proof names, passing or failing. */
export const proofOutputs = (proof: Proof): string[] => [...proof.passes, ...proof.fails.map(failOutput)];

/** The outputs the grader `grader` (its `assert` value or `vars.rubric`) must fail: the bare names, and the entries aimed at it. */
export const failsFor = (proof: Proof, grader: string): string[] =>
  proof.fails.flatMap((entry) => (typeof entry === 'string' || entry.grader === grader ? [failOutput(entry)] : []));

/** The graders `fails` entries aim at, which a case must also use. */
export const aimedGraders = (proof: Proof): string[] =>
  proof.fails.flatMap((entry) => (typeof entry === 'string' ? [] : [entry.grader]));
