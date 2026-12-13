import type { RunMetadata } from './metadata.pure.ts';

export const PROOF_FOLDER = 'proof';
export const PROOF_FILE = 'proof.json';
const JSON_ROUND = '.json';

/** A case's proof: the file names of its known-good round and its known-bad round, both beside `proof.json`. */
export interface CaseProof {
  readonly good: string;
  readonly bad: string;
}

/** `cases/<suite>/proof/proof.json`: each case ID of the suite maps to its proof. */
export type ProofFile = Readonly<Record<string, CaseProof>>;

/** What a grader sees of one run: the output text, and for a metadata grader the run metadata. */
export interface Round {
  readonly output: string;
  readonly metadata?: Partial<RunMetadata>;
}

/** A `.json` round holds `{ "output", "metadata" }`; any other file is the output text itself. */
export function parseRound(fileName: string, text: string): Round {
  if (!fileName.endsWith(JSON_ROUND)) return { output: text };
  const { output = '', metadata } = JSON.parse(text) as { output?: string; metadata?: Partial<RunMetadata> };
  return { output, metadata };
}

/** Both rounds of one case's proof. */
export const proofRounds = ({ good, bad }: CaseProof): string[] => [good, bad];

/** The suite a proof covers: its case IDs, those with a code grader (`provable`), and the rounds stored beside `proof.json`. */
export interface ProofSuite {
  readonly caseIds: readonly string[];
  readonly provable: readonly string[];
  readonly files: readonly string[];
}

/** What is wrong with a suite's proof, as text. */
export function proofShapeFailures(proof: ProofFile, { caseIds, provable, files }: ProofSuite): string[] {
  const named = Object.values(proof).flatMap(proofRounds);
  return [
    ...provable.filter((id) => proof[id] === undefined).map((id) => `${id} has a code grader and no proof entry`),
    ...Object.keys(proof)
      .filter((id) => !caseIds.includes(id))
      .map((id) => `proof entry ${id} names no case of the suite`),
    ...Object.entries(proof)
      .filter(([, { good, bad }]) => good === bad)
      .map(([id]) => `${id} uses one round as its known-good and its known-bad`),
    ...[...new Set(named)].filter((file) => !files.includes(file)).map((file) => `proof names ${file}, which is gone`),
    ...files.filter((file) => !named.includes(file)).map((file) => `${file} is no case's known-good or known-bad`),
  ];
}
