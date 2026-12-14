import path from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { under } from './absolute.pure.ts';
import type { Grader } from './graders/grader.types.ts';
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

export interface Assertion {
  readonly type?: string;
  readonly value?: unknown;
  readonly config?: unknown;
}

export interface ProvableCase {
  readonly assert?: readonly Assertion[];
  readonly metadata?: { readonly id?: string };
}

const fileUrl = (file: string): string => `file://${file.split(path.sep).map(encodeURIComponent).join('/')}`;

function textOf(fs: Fs, file: AbsolutePath): string {
  const read = fs.read(file);
  if (read.kind !== 'text') throw new Error(`cannot read ${file}: ${read.kind === 'failed' ? read.code : read.kind}`);
  return read.text;
}

export interface ProofStore {
  readonly proof: ProofFile;
  readonly files: readonly string[];
  readonly read: (name: string) => Round;
}

interface FileGrader {
  readonly assertion: Assertion;
  readonly file: AbsolutePath;
}

const graderPath = (skillFolder: AbsolutePath, assertion: Assertion): AbsolutePath | undefined =>
  typeof assertion.value === 'string' && assertion.value.startsWith(FILE_PREFIX)
    ? under(skillFolder, assertion.value.slice(FILE_PREFIX.length))
    : undefined;

export const fileGraders = (skillFolder: AbsolutePath, testCase: ProvableCase): FileGrader[] =>
  (testCase.assert ?? []).flatMap((assertion) => {
    const file = graderPath(skillFolder, assertion);
    return file === undefined ? [] : [{ assertion, file }];
  });

const codeGraders = (skillFolder: AbsolutePath, testCase: ProvableCase): FileGrader[] =>
  fileGraders(skillFolder, testCase).filter(({ assertion }) => assertion.type === CODE_ASSERTION);

export function proofStore(fs: Fs, skillFolder: AbsolutePath, suite: string): ProofStore {
  const folder = under(skillFolder, 'cases', suite, PROOF_FOLDER);
  const file = under(folder, PROOF_FILE);
  return {
    proof: fs.kindOf(file, true) === undefined ? {} : (JSON.parse(textOf(fs, file)) as ProofFile),
    files: (fs.list(folder) ?? []).map((entry) => entry.name).filter((name) => name !== PROOF_FILE),
    read: (name) => parseRound(name, textOf(fs, under(folder, name))),
  };
}

const loadGrader = async (file: string): Promise<Grader> =>
  ((await import(fileUrl(file))) as { default: Grader }).default;

const verdictsOn = (skillFolder: AbsolutePath, testCase: ProvableCase, round: Round) =>
  Promise.all(
    codeGraders(skillFolder, testCase).map(async ({ assertion, file }) => ({
      label: path.relative(skillFolder, file),
      pass: (await loadGrader(file))(round.output, {
        config: assertion.config as GraderContext['config'],
        metadata: round.metadata,
      }).pass,
    })),
  );

async function caseProofFailures(
  skillFolder: AbsolutePath,
  testCase: ProvableCase,
  { entry, store }: { entry: CaseProof; store: ProofStore },
): Promise<string[]> {
  const [good, bad] = await Promise.all([
    verdictsOn(skillFolder, testCase, store.read(entry.good)),
    verdictsOn(skillFolder, testCase, store.read(entry.bad)),
  ]);
  return [
    ...good.filter(({ pass }) => !pass).map(({ label }) => `${label} fails the known-good round ${entry.good}`),
    ...(bad.some(({ pass }) => !pass) ? [] : [`no code grader fails the known-bad round ${entry.bad}`]),
  ].map((failure) => `${testCase.metadata?.id}: ${failure}`);
}

export async function suiteProofFailures(
  skillFolder: AbsolutePath,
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
