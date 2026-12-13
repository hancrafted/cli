import type { RunMetadata } from './metadata.pure.ts';

export const PROOF_FOLDER = 'proof';
export const PROOF_FILE = 'proof.json';
const JSON_ROUND = '.json';

export interface CaseProof {
  readonly good: string;
  readonly bad: string;
}

export type ProofFile = Readonly<Record<string, CaseProof>>;

export interface Round {
  readonly output: string;
  readonly metadata?: Partial<RunMetadata>;
}

export function parseRound(fileName: string, text: string): Round {
  if (!fileName.endsWith(JSON_ROUND)) return { output: text };
  const { output = '', metadata } = JSON.parse(text) as { output?: string; metadata?: Partial<RunMetadata> };
  return { output, metadata };
}

export const proofRounds = ({ good, bad }: CaseProof): string[] => [good, bad];

export interface ProofSuite {
  readonly caseIds: readonly string[];
  readonly provable: readonly string[];
  readonly files: readonly string[];
}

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
