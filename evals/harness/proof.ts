import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import type { Grader } from './graders/grader.types.ts';
import { NOT_GRADED_OUTCOME } from './graders/verdict.pure.ts';
import type { GraderContext } from './metadata.pure.ts';
import {
  type CaseProof,
  parseRound,
  PROOF_FILE,
  PROOF_FOLDER,
  type ProofFile,
  proofShapeFailures,
  type Round,
} from './proof.pure.ts';

const FILE_PREFIX = 'file://';
const CODE_ASSERTION = 'javascript';

interface Assertion {
  readonly assert?: readonly Assertion[];
  readonly type?: string;
  readonly value?: unknown;
  readonly config?: unknown;
}

export interface ProvableCase {
  readonly assert?: readonly Assertion[];
  readonly metadata?: { readonly id?: string };
}

export interface ProofStore {
  readonly proof: ProofFile;
  readonly files: readonly string[];
  readonly read: (name: string) => Round;
}

interface FileGrader {
  readonly assertion: Assertion;
  readonly file: string;
}

const graderPath = (skillFolder: string, assertion: Assertion): string | undefined =>
  typeof assertion.value === 'string' && assertion.value.startsWith(FILE_PREFIX)
    ? path.join(skillFolder, assertion.value.slice(FILE_PREFIX.length))
    : undefined;

const assertionsOf = (assertions: readonly Assertion[] = []): Assertion[] =>
  assertions.flatMap((assertion) => [assertion, ...assertionsOf(assertion.assert)]);

const codeGraders = (skillFolder: string, testCase: ProvableCase): FileGrader[] =>
  assertionsOf(testCase.assert)
    .filter(({ type }) => type === CODE_ASSERTION)
    .flatMap((assertion) => {
      const file = graderPath(skillFolder, assertion);
      return file === undefined ? [] : [{ assertion, file }];
    });

export function proofStore(skillFolder: string, suite: string): ProofStore {
  const folder = path.join(skillFolder, 'cases', suite, PROOF_FOLDER);
  const file = path.join(folder, PROOF_FILE);
  return {
    proof: existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as ProofFile) : {},
    files: existsSync(folder) ? readdirSync(folder).filter((name) => name !== PROOF_FILE) : [],
    read: (name) => parseRound(name, readFileSync(path.join(folder, name), 'utf8')),
  };
}

const loadGrader = async (file: string): Promise<Grader> =>
  ((await import(pathToFileURL(file).href)) as { default: Grader }).default;

const verdictsOn = (skillFolder: string, testCase: ProvableCase, round: Round) =>
  Promise.all(
    codeGraders(skillFolder, testCase).map(async ({ assertion, file }) => {
      const grade = await loadGrader(file);
      const verdict = grade(round.output, {
        config: assertion.config as GraderContext['config'],
        metadata: round.metadata,
      });
      const outcome = verdict.metadata?.outcome ?? (verdict.pass ? 'pass' : 'fail');
      return { label: path.relative(skillFolder, file), outcome };
    }),
  );

async function caseProofFailures(
  skillFolder: string,
  testCase: ProvableCase,
  { entry, store }: { entry: CaseProof; store: ProofStore },
): Promise<string[]> {
  const [good, bad] = await Promise.all([
    verdictsOn(skillFolder, testCase, store.read(entry.good)),
    verdictsOn(skillFolder, testCase, store.read(entry.bad)),
  ]);
  return [
    ...good
      .filter(({ outcome }) => outcome !== 'pass')
      .map(({ label, outcome }) => {
        const problem = outcome === NOT_GRADED_OUTCOME ? 'did not grade' : 'fails';
        return `${label} ${problem} the known-good round ${entry.good}`;
      }),
    ...(bad.some(({ outcome }) => outcome === 'fail') ? [] : [`no code grader fails the known-bad round ${entry.bad}`]),
  ].map((failure) => `${testCase.metadata?.id}: ${failure}`);
}

export async function suiteProofFailures(
  skillFolder: string,
  cases: readonly ProvableCase[],
  store: ProofStore,
): Promise<string[]> {
  const ids = cases.flatMap(({ metadata }) => metadata?.id ?? []);
  const provable = cases.filter((testCase) => codeGraders(skillFolder, testCase).length > 0);
  const proven = provable.flatMap((testCase) => {
    const entry = store.proof[testCase.metadata?.id ?? ''];
    const present = entry !== undefined && store.files.includes(entry.good) && store.files.includes(entry.bad);
    return present ? [caseProofFailures(skillFolder, testCase, { entry, store })] : [];
  });
  const provableIds = provable.flatMap(({ metadata }) => metadata?.id ?? []);
  return [
    ...proofShapeFailures(store.proof, { caseIds: ids, provable: provableIds, files: store.files }),
    ...(await Promise.all(proven)).flat(),
  ];
}
