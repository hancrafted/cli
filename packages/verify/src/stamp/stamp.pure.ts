export interface PassStamp {
  commit: string;
  inputs: string;
}

export interface InputHash {
  name: string;
  hash: string;
}

export const STAMP_PATH = 'hancrafted/push-stamp.json';

export const STAMPED_INPUTS: readonly string[] = [
  'harness.config.json',
  'package.json',
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
];

export function inputsFingerprint(hashes: readonly InputHash[]): string {
  return hashes.map(({ name, hash }) => `${hash} ${name}`).join('\n');
}

export function encodeStamp(stamp: PassStamp): string {
  return `${JSON.stringify(stamp)}\n`;
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value !== '';

export function parseStamp(text: string): PassStamp | undefined {
  try {
    const { commit, inputs } = JSON.parse(text) as Partial<Record<keyof PassStamp, unknown>>;
    return isNonEmptyString(commit) && isNonEmptyString(inputs) ? { commit, inputs } : undefined;
  } catch {
    return undefined;
  }
}

export function stampCovers(stamp: PassStamp | undefined, pushed: readonly string[], inputs: string): boolean {
  if (stamp === undefined || stamp.inputs === '' || stamp.inputs !== inputs) return false;
  return pushed.length > 0 && pushed.every((commit) => commit === stamp.commit);
}
