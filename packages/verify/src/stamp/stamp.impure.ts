import { dirname } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { headCommit, runGit, workingTreeStatus } from '../facts/git-facts.impure.ts';
import { treeBlobs } from '../snapshot/snapshot.pure.ts';
import {
  encodeStamp,
  inputsFingerprint,
  parseStamp,
  STAMP_PATH,
  STAMPED_INPUTS,
  stampCovers,
  type PassStamp,
  type PushToCover,
} from './stamp.pure.ts';

type StampPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface Basis extends Omit<PassStamp, 'steps'> {
  clean: boolean;
}

async function inputsAt(ports: StampPorts, cwd: AbsolutePath, commit: string): Promise<string> {
  const listed = await runGit(ports, cwd, ['ls-tree', commit, '--', ...STAMPED_INPUTS]);
  if (listed.status !== 0) return '';
  const blobs = treeBlobs(listed.stdout);
  const hashes = STAMPED_INPUTS.flatMap((name) => (blobs[name] === undefined ? [] : [{ name, hash: blobs[name] }]));
  return inputsFingerprint(hashes);
}

export async function readBasis(ports: StampPorts, cwd: AbsolutePath): Promise<Basis | undefined> {
  const commit = await headCommit(ports, cwd);
  const status = await workingTreeStatus(ports, cwd);
  const inputs = commit === undefined ? '' : await inputsAt(ports, cwd, commit);
  if (commit === undefined || status === undefined || inputs === '') return undefined;
  return { commit, inputs, clean: status === '' };
}

async function stampFile(ports: StampPorts, cwd: AbsolutePath): Promise<AbsolutePath | undefined> {
  const run = await runGit(ports, cwd, ['rev-parse', '--path-format=absolute', '--git-path', STAMP_PATH]);
  return run.status === 0 && run.stdout !== '' ? (run.stdout as AbsolutePath) : undefined;
}

export async function coveringStamp(
  ports: StampPorts,
  cwd: AbsolutePath,
  push: Omit<PushToCover, 'inputs'>,
): Promise<PassStamp | undefined> {
  const file = await stampFile(ports, cwd);
  if (file === undefined) return undefined;
  const read = ports.fs.read(file);
  const stamp = read.kind === 'text' ? parseStamp(read.text) : undefined;
  if (stamp === undefined) return undefined;
  const inputs = await inputsAt(ports, cwd, push.commit);
  return stampCovers(stamp, { ...push, inputs }) ? stamp : undefined;
}

function whyUnstamped(before: Basis | undefined, after: Basis | undefined): string | undefined {
  if (before === undefined || after === undefined) return 'git could not read the commit or its inputs';
  if (!before.clean || !after.clean) return 'the working tree has uncommitted changes';
  if (before.commit !== after.commit || before.inputs !== after.inputs) return 'the commit or its inputs changed';
  return undefined;
}

async function writeStamp(ports: StampPorts, cwd: AbsolutePath, stamp: PassStamp): Promise<string> {
  const file = await stampFile(ports, cwd);
  if (file === undefined) return '○ no pass stamp written: git gave no stamp path';
  try {
    ports.fs.makeDirectory(dirname(file) as AbsolutePath, false);
    ports.fs.write(file, encodeStamp(stamp));
  } catch (error) {
    return `○ no pass stamp written: ${error instanceof Error ? error.message : String(error)}`;
  }
  return `✔ pass stamp written for ${stamp.commit.slice(0, 12)}: the pre-push hook lets this commit through without a rerun`;
}

export interface PassRecord {
  before: Basis | undefined;
  steps: string[];
}

export async function recordPass(ports: StampPorts, cwd: AbsolutePath, { before, steps }: PassRecord): Promise<string> {
  const reason = whyUnstamped(before, await readBasis(ports, cwd));
  if (reason !== undefined || before === undefined) return `○ no pass stamp written: ${reason}`;
  return writeStamp(ports, cwd, { commit: before.commit, inputs: before.inputs, steps });
}

export async function stampCommit(
  ports: StampPorts,
  cwd: AbsolutePath,
  passed: Omit<PassStamp, 'inputs'>,
): Promise<string> {
  const inputs = await inputsAt(ports, cwd, passed.commit);
  if (inputs === '') return '○ no pass stamp written: git could not read the commit or its inputs';
  return writeStamp(ports, cwd, { ...passed, inputs });
}
