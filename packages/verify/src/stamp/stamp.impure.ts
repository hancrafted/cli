import { dirname, join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { runGit } from '../facts/git-facts.impure.ts';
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

async function inputsOf(ports: StampPorts, cwd: AbsolutePath): Promise<string> {
  const names = STAMPED_INPUTS.filter((name) => ports.fs.kindOf(join(cwd, name) as AbsolutePath, true) === 'file');
  if (names.length === 0) return '';
  const hashes = await runGit(ports, cwd, ['hash-object', '--', ...names]);
  const lines = hashes.stdout.split('\n');
  if (hashes.status !== 0 || lines.length !== names.length) return '';
  return inputsFingerprint(names.map((name, index) => ({ name, hash: lines[index] ?? '' })));
}

export async function readBasis(ports: StampPorts, cwd: AbsolutePath): Promise<Basis | undefined> {
  const head = await runGit(ports, cwd, ['rev-parse', 'HEAD']);
  const status = await runGit(ports, cwd, [
    'status',
    '--porcelain',
    '--untracked-files=all',
    '--ignore-submodules=none',
  ]);
  const inputs = await inputsOf(ports, cwd);
  if (head.status !== 0 || status.status !== 0 || head.stdout === '' || inputs === '') return undefined;
  return { commit: head.stdout, inputs, clean: status.stdout === '' };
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
  const basis = await readBasis(ports, cwd);
  if (file === undefined || basis === undefined) return undefined;
  const read = ports.fs.read(file);
  const stamp = read.kind === 'text' ? parseStamp(read.text) : undefined;
  return stampCovers(stamp, { ...push, inputs: basis.inputs }) ? stamp : undefined;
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
